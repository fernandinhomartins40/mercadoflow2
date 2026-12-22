"""Verify completed MCP state against approved versioned plans."""
from PIL import Image, ImageStat
from encartes_global_v3 import OUT,read,save,SIZES

def verify():
    inventory={x['id']:x for x in read(OUT/'inventario.json')}
    report=[]
    for path in sorted(OUT.glob('*/plano.json')):
        p=read(path);state=read(path.parent/'mcp.json');tid=p['theme_id'];issues=[]
        final=state.get('final',{});formats={f['formato']:f for f in final.get('formatos',[])}
        if final.get('situacao')!=inventory[tid]['situacao']:issues.append('publication status changed')
        if final.get('animacao',{}).get('presets')!=p['style']['animacoes']['lista']:issues.append('animation options differ')
        for group,fields in p['style']['estilo'].items():
            for key,value in fields.items():
                actual=final.get('estilo',{}).get(group,{}).get(key)
                if isinstance(value,str) and value.startswith('#'):
                    actual=actual.lower() if isinstance(actual,str) else actual;value=value.lower()
                if actual!=value:issues.append('style '+group+'.'+key)
        for fmt,args in p['formats'].items():
            f=state.get('formats',{}).get(fmt,{})
            if not f.get('mounted') or not f.get('preview'):issues.append(fmt+': incomplete')
            if f.get('applied_plan')!=args:issues.append(fmt+': stale applied plan')
            remote=formats.get(fmt,{})
            elements={el['id']:el for el in remote.get('enfeites',[])}
            for el in args['elementos']:
                actual=elements.get(el['id'],{})
                for field in ('cx','cy','largura','rotacao'):
                    if abs(actual.get(field,-999)-el.get(field,0))>.00015:issues.append(fmt+': geometry '+el['id']+' '+field)
                if actual.get('parado',False)!=el.get('parado',False):issues.append(fmt+': animation '+el['id'])
            for name,box in args['areas'].items():
                if name=='selo' and p.get('disable_global_seal'):
                    if remote.get('areas',{}).get('selo'):issues.append(fmt+': duplicate global seal')
                    continue
                actual=remote.get('areas',{}).get(name,{})
                if any(abs(actual.get(k,-999)-v)>.00015 for k,v in box.items()):issues.append(fmt+': area '+name)
            pic=path.parent/(fmt+'-completo.png')
            if pic.exists():
                with Image.open(pic) as im:
                    size=SIZES[fmt]
                    if abs(im.width/im.height/(size[0]/size[1])-1)>.005:issues.append(fmt+': screenshot ratio')
                    sample=im.convert('RGB');sample.thumbnail((160,160))
                    if max(ImageStat.Stat(sample).stddev)<12:issues.append(fmt+': blank screenshot')
            else:issues.append(fmt+': missing screenshot')
        report.append({'id':tid,'name':inventory[tid]['nome'],'published':final.get('situacao')=='publicado','formats':len(formats),'issues':issues})
    save(OUT/'verificacao-final.json',report)
    print({'themes':len(report),'formats':sum(x['formats'] for x in report),'issues':[x for x in report if x['issues']]})
    if any(x['issues'] for x in report):raise SystemExit(1)
if __name__=='__main__':verify()
