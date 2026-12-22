"""Inspect exported masters/layout geometry and build complete-render review sheets."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
from encartes_global_v3 import OUT,SIZES,read,save

def audit(only=None):
    report=[x for x in read(OUT/'audit.json') if x['id']!=only] if only and (OUT/'audit.json').exists() else []
    for path in sorted(OUT.glob('*/plano.json')):
        if only and path.parent.name!=only:continue
        p=read(path);issues=[]
        for fmt,args in p['formats'].items():
            W,H=SIZES[fmt]
            with Image.open(args['base']) as im:
                if im.size!=(W,H): issues.append([fmt,'base dimensions',im.size])
            for el in args['elementos']:
                with Image.open(el['caminho']) as im:
                    if 'A' not in im.getbands(): issues.append([fmt,el['id'],'no alpha']);continue
                    a=im.getchannel('A');a=a.resize((round(W*el['largura']),round(W*el['largura']*im.height/im.width)),Image.Resampling.LANCZOS)
                    if el.get('rotacao'): a=a.rotate(-el['rotacao'],Image.Resampling.BICUBIC,expand=True)
                    full=Image.new('L',(W,H));full.paste(a,(round(el['cx']*W-a.width/2),round(el['cy']*H-a.height/2)))
                    for name in ['produtos','logo','rodape']:
                        box=args['areas'][name];crop=full.crop((round(box['x']*W),round(box['y']*H),round((box['x']+box['w'])*W),round((box['y']+box['h'])*H)))
                        visible=sum(crop.histogram()[64:]);fraction=visible/(crop.width*crop.height)
                        if fraction>.0005: issues.append([fmt,el['id'],name,round(fraction,5)])
        state=read(path.parent/'mcp.json') if (path.parent/'mcp.json').exists() else {}
        report.append({'id':p['theme_id'],'issues':issues,'mounted':sum(bool(v.get('mounted')) for v in state.get('formats',{}).values()),'previews':len(list(path.parent.glob('*-completo.png'))),'state':state.get('status')})
    report.sort(key=lambda x:x['id']);save(OUT/'audit.json',report)
    print(json.dumps(report,ensure_ascii=True))

def sheets(guides=False):
    paths=sorted(OUT.glob('*/plano.json'))
    for group in range(0,len(paths),4):
        canvas=Image.new('RGB',(1600,4*500),'#ddd');d=ImageDraw.Draw(canvas)
        for row,path in enumerate(paths[group:group+4]):
            p=read(path);d.text((8,row*500+3),p['family']+' '+p['theme_id'],fill='black')
            for col,fmt in enumerate(SIZES):
                pic=path.parent/(fmt+('-guias.jpg' if guides else '-completo.png'))
                if not pic.exists():continue
                im=Image.open(pic).convert('RGB');im.thumbnail((310,465))
                canvas.paste(im,(col*320+(320-im.width)//2,row*500+25))
        canvas.save(OUT/f'{"guias" if guides else "contato"}-{group//4+1:02}.jpg',quality=90)
if __name__=='__main__': audit();sheets()
