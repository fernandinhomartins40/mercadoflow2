"""Revise existing Designi drafts through MCP with individual animated objects.

Preserves the approved sources and old deliveries; new layout and review files
live under revisao-profissional-v2. No theme is created or published here.
"""
import argparse
import json
import math
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageOps
from encartes_mcp import MercadoFlowMCP

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'skills/encartes-fieis/scripts'))
import encartes as e

FAMILY={
 '13506680':'industrial','10628824':'sport','10018045':'peach',
 '12329809':'neon','12329777':'neon','13823991':'weekly','13823983':'weekly',
 '13900106':'fresh','13900105':'daily','13752869':'blue','13752864':'blue',
 '13035614':'client','13035617':'client','14016870':'economy','14016869':'economy',
 '14014374':'house','14014381':'house','13121915':'super','13999547':'redblack','10630077':'goldblack',
}
# tag, price text, product card, name, accent, shape, price font, name font
STYLES={
 'industrial':('#FFC329','#171717','#FFF9EC','#171717','#E79715','burst','archivo-black','barlow-condensed'),
 'sport':('#145C2D','#FFFFFF','#FFFFF0','#174329','#E6B420','pill','titan','roboto-condensed'),
 'peach':('#E63723','#FFFFFF','#FFF8EE','#62351F','#EC8B23','ribbon','passion','poppins'),
 'neon':('#9BF54A','#10241A','#173127','#F3FFE8','#7DDB41','square','bebas','oswald'),
 'weekly':('#FFD527','#153997','#FFFFFF','#12244B','#225DD5','rounded','titan','barlow-condensed'),
 'fresh':('#D2EF75','#174F40','#FFFFF3','#174F40','#68A62F','pill','lilita','rubik'),
 'daily':('#175346','#FFFFFF','#F8FFE9','#163F34','#9FC53C','rounded','archivo-black','rubik'),
 'blue':('#FFDD25','#103BAE','#F6FAFF','#143F86','#F1BA13','ribbon','anton','montserrat'),
 'client':('#D72925','#FFFFFF','#FFFAEC','#653127','#F2AE25','burst','passion','barlow-condensed'),
 'economy':('#FFCE25','#8C2030','#FFF5DA','#6F2230','#B83943','burst','archivo-black','oswald'),
 'house':('#087CD8','#FFFFFF','#FAFDFF','#123550','#FFD91D','pill','titan','poppins'),
 'super':('#FFE22A','#191919','#FFFCF2','#191919','#E5AB0D','ribbon','archivo-black','barlow-condensed'),
 'redblack':('#CF1F34','#FFFFFF','#FFF8F2','#28151C','#F1B838','square','anton','oswald'),
 'goldblack':('#E7B83B','#1C1A17','#FFFBEF','#29251B','#B58922','rounded','alfa-slab','barlow-condensed'),
}

def fit_transform(path, box, size):
    W,H=size
    with Image.open(path) as im: iw,ih=im.size
    width=min(box['w'],box['h']*H/W*iw/ih)
    return {'cx':box['x']+box['w']/2,'cy':box['y']+box['h']/2,'largura':width,'rotacao':0,'opacidade':1}

def compact(source,target):
    if target.exists(): return target
    with Image.open(source) as im:
        image=im.convert('RGBA'); a=image.getchannel('A')
        bounds=a.point(lambda v:255 if v>=12 else 0).getbbox()
        if not bounds: raise ValueError('Asset vazio: '+str(source))
        # Internal asset crop preserves every visible source pixel; no redraw.
        bounds=(max(0,bounds[0]-6),max(0,bounds[1]-6),min(image.width,bounds[2]+6),min(image.height,bounds[3]+6))
        cropped=image.crop(bounds)
        pad=max(8,round(max(cropped.size)*.025))
        out=Image.new('RGBA',(cropped.width+pad*2,cropped.height+pad*2))
        out.alpha_composite(cropped,(pad,pad));target.parent.mkdir(parents=True,exist_ok=True);out.save(target)
    return target

def layout_for(family,fmt):
    # TV has its own editorial hierarchy: campaign left, products right.
    if fmt=='tv':
        return dict(seal=dict(x=.045,y=.08,w=.315,h=.48),logo=dict(x=.075,y=.64,w=.265,h=.15),
                    products=dict(x=.40,y=.065,w=.55,h=.77),footer=dict(x=.075,y=.90,w=.80,h=.055))
    if fmt=='square':
        if family in ('peach','weekly','client','super','blue'):
            return dict(seal=dict(x=.04,y=.045,w=.61,h=.30),logo=dict(x=.70,y=.075,w=.25,h=.15),
                        products=dict(x=.06,y=.39,w=.88,h=.43),footer=dict(x=.12,y=.90,w=.76,h=.055))
        return dict(seal=dict(x=.05,y=.035,w=.57,h=.32),logo=dict(x=.69,y=.08,w=.26,h=.15),
                    products=dict(x=.06,y=.40,w=.88,h=.42),footer=dict(x=.12,y=.90,w=.76,h=.055))
    # Big centered badge; a real brand block below the products, not a tiny icon.
    tall=family in ('neon','sport','economy','industrial','goldblack','redblack')
    h=.34 if tall else .28
    if fmt=='story': h+=.015
    return dict(seal=dict(x=.075,y=.035,w=.85,h=h),logo=dict(x=.14,y=.855,w=.32,h=.095),
                products=dict(x=.065 if family!='blue' else .12,y=h+.075,w=.87 if family!='blue' else .79,h=.80-(h+.075)),
                footer=dict(x=.50,y=.87,w=.42,h=.065))

def style_for(family,index):
    tag,number,card,name,accent,shape,price,font=STYLES[family]
    opacity=.88 if family=='neon' else (.94 if family in ('industrial','peach','redblack','goldblack') else .97)
    radius=.18 if family in ('fresh','daily','house','sport') else .055
    return {'cores':dict(etiqueta=tag,numero=number,cartao=card,nome=name,faixa=accent),
            'estilo':{'fonts':dict(price=price,name=font,text='inter'),
                      'tag':dict(shape=shape,tilt=-3 if shape in ('burst','ribbon') else 0,align='right' if shape=='ribbon' else 'center',size=.94,currency=True,cents='super',border='#FFF7D8' if family in ('industrial','goldblack') else None,borderWidth=.025,shadow=True),
                      'card':dict(style='solid',radius=radius,shadow=True,border=accent,borderWidth=.008,opacity=opacity),
                      'name':dict(case='upper' if family in ('neon','industrial','economy','redblack') else 'title',weight=700,maxLines=3,align='center',size=1.08),
                      'oldPrice':dict(show=True),
                      'footer':dict(color='#FFFFFF' if family in ('neon','daily','fresh','house') else '#26313E',band='#123D32' if family in ('daily','fresh') else '#091C3F' if family=='house' else '#10261B' if family=='neon' else '#FFFFFF',bandOpacity=.84,size=1.05,weight=600,align='center',case='none',shadow=False)},
            'animacoes':dict(lista=['respirar','entrada','festa'] if family in ('sport','weekly','house','client','super') else ['respirar','entrada'],padrao='respirar',duracao=10)}

def prepare(identifier):
    q=e.read_json(ROOT/'data/encartes/designi/fila-geracao.json');item=next(i for i in q['items'] if i['id']==identifier)
    job=Path(item['job']);state=e.read_json(job/'job.json');old=e.read_json(job/'mcp/montagem.json')
    root=job/'revisao-profissional-v2';root.mkdir(exist_ok=True)
    if (root/'plano.json').exists(): return job,e.read_json(root/'plano.json')
    family=FAMILY[identifier];plan=e.read_json(job/state['layer_plan']['file'])
    seal_source=root/'selo-3d.png' if (root/'selo-3d.png').exists() else job/state['assets']['selo']['final']
    seal=compact(seal_source,root/'masters/selo.png')
    assets=[]
    for el in plan['elements']:
        if el.get('animated'):
            asset=compact(job/state['assets']['elemento-'+el['id']]['final'],root/'masters'/(el['id']+'.png'))
            assets.append((el['id'],asset))
    config={'reference_id':identifier,'theme_id':old['theme_id'],'page':old['page'],'family':family,
            'style':style_for(family,q['items'].index(item)), 'formats':{}}
    e.write_json(root/'antes-mcp.json',old)
    source_root=job/state['delivery']['root']
    for fmt,size in e.FORMATS.items():
        W,H=size;l=layout_for(family,fmt)
        seal_t=fit_transform(seal,l['seal'],size)
        layers=[]
        for n,(name,path) in enumerate(assets):
            # Border ornaments retain their campaign identity and stay outside content.
            if fmt=='tv':
                positions=[(.025,.08,.11,-14),(.975,.935,.105,12),(.035,.94,.09,-8)]
            elif fmt=='square':
                positions=[(.025,.055,.15,-12),(.97,.96,.14,14),(.02,.95,.13,-5)]
            else:
                positions=[(.97,.065,.17,-12),(.025,.975,.17,15),(.02,.065,.15,-8)]
            cx,cy,w,rot=positions[n%len(positions)]
            layers.append({'caminho':str(path),'id':name,'nome':name.replace('-',' ').capitalize(),
                           'cx':cx,'cy':cy,'largura':w,'rotacao':rot,'opacidade':1,'parado':False})
        layers.append({'caminho':str(seal),'id':'selo-3d','nome':'Selo 3D da campanha',**seal_t,'parado':True})
        revised_base=root/'fundos-preparados'/('fundo-'+fmt+'.png')
        base=revised_base if revised_base.exists() else source_root/fmt/'fundo.png'
        config['formats'][fmt]={'tema_id':old['theme_id'],'formato':fmt,'base':str(base),
                                'elementos':layers,'areas':{'produtos':l['products'],'logo':l['logo'],'rodape':l['footer'],'selo':l['seal']}}
        # Export separate full-canvas layers, keeping automatic placement for reuse.
        folder=root/fmt;folder.mkdir(exist_ok=True)
        with Image.open(base) as im:canvas=im.convert('RGBA');canvas.save(folder/'fundo.png')
        for layer in layers:
            with Image.open(layer['caminho']) as im:image=im.convert('RGBA')
            w=round(layer['largura']*W);h=round(image.height*w/image.width)
            image=image.resize((w,h),Image.Resampling.LANCZOS)
            if layer['rotacao']:image=image.rotate(-layer['rotacao'],Image.Resampling.BICUBIC,expand=True)
            full=Image.new('RGBA',size);full.alpha_composite(image,(round(layer['cx']*W-image.width/2),round(layer['cy']*H-image.height/2)))
            full.save(folder/(layer['id']+'.png'));canvas.alpha_composite(full)
        products=l['products'];box=(round(products['x']*W),round(products['y']*H),round((products['x']+products['w'])*W),round((products['y']+products['h'])*H))
        for layer in layers:
            with Image.open(folder/(layer['id']+'.png')) as im:
                a=im.getchannel('A').crop(box);fraction=sum(a.histogram()[32:])/(a.width*a.height)
                if fraction>.0001:raise ValueError(f'{identifier}/{fmt}/{layer["id"]} invade produtos {fraction}')
        canvas.convert('RGB').save(folder/'previa-local.jpg',quality=94)
    e.write_json(root/'plano.json',config)
    return job,config

def run(identifier,upload):
    job,config=prepare(identifier);root=job/'revisao-profissional-v2';progress_path=root/'mcp.json'
    progress=e.read_json(progress_path) if progress_path.exists() else {'formats':{},'calls':[]}
    if not upload:print(str(root));return
    with MercadoFlowMCP() as mcp:
        mcp.call('guia_de_criacao')
        def call(name,args):
            r=mcp.call(name,args);progress['calls'].append({'name':name,'arguments':args,'response':r});e.write_json(progress_path,progress);return r
        if 'before' not in progress:
            progress['before']=call('ver_tema',{'tema_id':config['theme_id']})
        for fmt,args in config['formats'].items():
            if progress['formats'].get(fmt,{}).get('complete'):continue
            call('montar_formato',args)
            review=call('revisar_formato',{'tema_id':config['theme_id'],'formato':fmt})
            for guides in (True,False):
                call('baixar_previa',{'tema_id':config['theme_id'],'formato':fmt,'com_guias':guides,'salvar_em':str(root/fmt/('previa-guias.jpg' if guides else 'previa-remota.jpg'))})
            progress['formats'][fmt]={'complete':True,'review':review};e.write_json(progress_path,progress)
        if not progress.get('style_updated'):
            call('atualizar_tema',{'tema_id':config['theme_id'],**config['style']})
            progress['style_updated']=True;e.write_json(progress_path,progress)
        progress['final']=call('ver_tema',{'tema_id':config['theme_id']});progress['status']='awaiting-visual-review';e.write_json(progress_path,progress)
    print(config['page'])

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--id',required=True);p.add_argument('--upload',action='store_true');a=p.parse_args();run(a.id,a.upload)
