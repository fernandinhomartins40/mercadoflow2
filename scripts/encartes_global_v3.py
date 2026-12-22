"""Versioned, resumable refinement through the installed MercadoFlow MCP."""
import copy
import json
from pathlib import Path
import argparse
from concurrent.futures import ThreadPoolExecutor
from encartes_mcp import MercadoFlowMCP
from encartes_professional_v2 import fit_transform, style_for, layout_for, compact

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/encartes/revisao-global-v3'
SIZES={'story':(1080,1920),'post':(1080,1350),'square':(1080,1080),'a4':(2480,3508),'tv':(1920,1080)}
def read(p): return json.loads(p.read_text(encoding='utf-8'))
def save(p,v):
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps(v,ensure_ascii=False,indent=2),encoding='utf-8')

def prepare():
    for src in (ROOT/'data/encartes/geracoes/designi-lote-001').glob('*/revisao-profissional-v2/plano.json'):
        p=copy.deepcopy(read(src)); target=OUT/p['theme_id']/'plano.json'
        if target.exists(): continue
        family=p['family']; s=p['style']['estilo']
        special={
            'industrial':('photo','cut','gradient','none','burst','hero'),
            'sport':('price-top','arch','gradient','circle','circle','uniform'),
            'peach':('name-top','ticket','flat','none','hang','mosaic'),
            'neon':('classic','cut','glass','none','pill','uniform'),
            'weekly':('photo','rect','gradient','rays','burst','hero'),
            'fresh':('classic','arch','flat','circle','pill','uniform'),
            'daily':('name-top','ticket','flat','blob','hang','mosaic'),
            'blue':('classic','rect','gradient','circle','ribbon','hero'),
            'client':('name-top','ticket','gradient','blob','hang','uniform'),
            'economy':('photo','cut','flat','none','burst','hero'),
            'house':('price-top','arch','gradient','circle','circle','uniform'),
            'super':('classic','cut','flat','rays','burst','mosaic'),
            'redblack':('photo','cut','gradient','none','ribbon','hero'),
            'goldblack':('name-top','ticket','gradient','circle','hang','uniform'),
        }[family]
        layout,shape,fill,photo,tag,grid=special
        s['card'].update(layout=layout,shape=shape,fill=fill,photoBg=photo,photoShadow=True,vary='none')
        if fill=='glass': s['card'].update(opacity=.70,border='#BCEF91',shadow=False)
        s['tag'].update(shape=tag,gradient=True,tilt=-3 if tag=='hang' else 0,size=.96)
        s['grid']={'layout':grid,'gap':.85}
        s['badge']={'show':True,'shape':'tag' if shape=='ticket' else 'circle','position':'left'}
        s['name'].update(maxLines=2,size=1.02)
        for fmt,args in p['formats'].items():
            a=args['areas']
            # Give the customer brand an entire substantial footer block.
            if fmt=='tv':
                a['logo']={'x':.055,'y':.65,'w':.30,'h':.19}
                a['selo']={'x':.035,'y':.045,'w':.33,'h':.55}
            elif fmt=='square':
                a['logo']={'x':.68,'y':.055,'w':.28,'h':.22}
            else:
                a['logo']={'x':.08,'y':.835,'w':.43,'h':.125}
                a['rodape']={'x':.54,'y':.86,'w':.40,'h':.085}
            seal=next(el for el in args['elementos'] if el['id']=='selo-3d')
            seal.update(fit_transform(seal['caminho'],a['selo'],SIZES[fmt]))
        p['source_plan']=str(src)
        save(target,p)

def prepare_arrasar():
    tid='da597110-4253-4ee9-a794-9bafd68503eb'
    folder=OUT/tid
    pilot=ROOT/'data/encartes/geracoes/piloto-ofertas-de-arrasar/imagem-4f98b56eb6f28928'
    seal=compact(pilot/'finais/selo.png',folder/'masters/selo.png')
    objects=[compact(pilot/'finais/elementos'/f'cifrao-{n}.png',folder/'masters'/f'cifrao-{n}.png') for n in ('superior','inferior')]
    p={'theme_id':tid,'family':'arrasar','page':f'https://mercadoflow.com/super-admin/temas/{tid}','style':style_for('client',0),'formats':{},'disable_global_seal':True}
    p['style']['estilo']['card'].update(layout='name-top',shape='ticket',fill='gradient',photoShadow=True)
    p['style']['estilo']['tag'].update(shape='hang',gradient=True)
    p['style']['estilo']['grid']={'layout':'uniform','gap':.9}
    for fmt,size in SIZES.items():
        a=layout_for('client',fmt)
        areas={'selo':a['seal'],'produtos':a['products'],'logo':a['logo'],'rodape':a['footer']}
        if fmt=='tv': areas['logo']={'x':.055,'y':.65,'w':.30,'h':.19}
        elif fmt=='square': areas['logo']={'x':.68,'y':.055,'w':.28,'h':.22}
        else:
            areas['logo']={'x':.08,'y':.835,'w':.43,'h':.125}
            areas['rodape']={'x':.54,'y':.86,'w':.40,'h':.085}
        positions=[(.975,.055,.14,-10),(.025,.97,.14,12)] if fmt!='tv' else [(.025,.06,.11,-10),(.975,.94,.10,12)]
        layers=[{'caminho':str(obj),'id':obj.stem,'nome':obj.stem,'cx':cx,'cy':cy,'largura':w,'rotacao':rot,'parado':False} for obj,(cx,cy,w,rot) in zip(objects,positions)]
        layers.append({'caminho':str(seal),'id':'selo-3d','nome':'Selo 3D aprovado',**fit_transform(seal,areas['selo'],size),'parado':True})
        p['formats'][fmt]={'tema_id':tid,'formato':fmt,'base':str(pilot/'entrega/versao-001'/fmt/'fundo.png'),'elementos':layers,'areas':areas}
    save(folder/'plano.json',p)

def prepare_ofertao():
    tid='bd80dc21-9998-44e7-9727-710d4e82e779';folder=OUT/tid
    seal=folder/'masters/selo.png';obj=folder/'masters/percentual.png'
    p={'theme_id':tid,'family':'ofertao','page':f'https://mercadoflow.com/super-admin/temas/{tid}','style':style_for('client',0),'formats':{}}
    p['style']['cores'].update(etiqueta='#CE1021',numero='#FFFFFF',cartao='#FFFFFF',nome='#39231E',faixa='#E6B320')
    s=p['style']['estilo'];s['card'].update(layout='classic',shape='ticket',fill='gradient',photoShadow=True,photoBg='none');s['tag'].update(shape='ribbon',gradient=True);s['grid']={'layout':'hero','gap':.9};s['badge']={'show':True,'shape':'circle','position':'left'}
    for fmt,size in SIZES.items():
        if fmt=='tv':
            areas={'selo':dict(x=.04,y=.08,w=.28,h=.45),'logo':dict(x=.045,y=.62,w=.28,h=.16),'produtos':dict(x=.41,y=.07,w=.52,h=.66),'rodape':dict(x=.10,y=.90,w=.80,h=.06)}
        else:
            areas={'selo':dict(x=.18,y=.035,w=.64,h=.22),'logo':dict(x=.08,y=.86,w=.43,h=.10),'produtos':dict(x=.06,y=.34 if fmt=='post' else .31,w=.88,h=.46 if fmt=='post' else .49),'rodape':dict(x=.54,y=.875,w=.40,h=.07)}
        positions=[(.96,.075,.12,-10),(.03,.97,.11,15)]
        layers=[{'caminho':str(obj),'id':f'percentual-{i+1}','nome':f'Percentual dourado {i+1}','cx':cx,'cy':cy,'largura':w,'rotacao':rot,'parado':False} for i,(cx,cy,w,rot) in enumerate(positions)]
        layers.append({'caminho':str(seal),'id':'selo-3d','nome':'Ofertao do Dia 3D',**fit_transform(seal,areas['selo'],size),'parado':True})
        p['formats'][fmt]={'tema_id':tid,'formato':fmt,'base':str(folder/'fundos'/(fmt+'.png')),'elementos':layers,'areas':areas}
    save(folder/'plano.json',p)

def run(only=None):
    prepare()
    plans=sorted(OUT.glob('*/plano.json'))
    with MercadoFlowMCP(timeout=180) as m:
        m.call('guia_de_criacao')
        for path in plans:
            p=read(path);tid=p['theme_id']
            if only and tid!=only: continue
            folder=path.parent; statepath=folder/'mcp.json'
            state=read(statepath) if statepath.exists() else {'formats':{},'calls':[]}
            def call(name,args):
                result=m.call(name,args)
                state['calls'].append({'name':name,'arguments':args,'response':result})
                save(statepath,state)
                return result
            if 'before' not in state: state['before']=call('ver_tema',{'tema_id':tid});save(statepath,state)
            last_style={'tema_id':tid,**state['applied_style']} if state.get('applied_style') else next((c['arguments'] for c in reversed(state['calls']) if c['name']=='atualizar_tema' and 'estilo' in c['arguments']),None)
            if not state.get('style') or last_style!={'tema_id':tid,**p['style']}:
                call('atualizar_tema',{'tema_id':tid,**p['style']});state['style']=True;save(statepath,state)
                state['applied_style']=p['style']
                for f in state['formats'].values(): f.pop('preview',None)
                save(statepath,state)
            for fmt,args in p['formats'].items():
                f=state['formats'].setdefault(fmt,{})
                previous=next((c['arguments'] for c in reversed(state['calls']) if c['name']=='montar_formato' and c['arguments']['formato']==fmt),None)
                previous=f.get('applied_plan',previous)
                if f.get('mounted') and previous and previous!=args:
                    old={x['id']:x for x in previous['elementos']}
                    for el in args['elementos']:
                        fields={k:el[k] for k in ('cx','cy','largura','rotacao','opacidade','parado') if k in el}
                        if any(old.get(el['id'],{}).get(k)!=v for k,v in fields.items()):
                            call('ajustar_elemento',{'tema_id':tid,'formato':fmt,'elemento':el['id'],**fields})
                    if previous['areas']!=args['areas']:
                        areas=copy.deepcopy(args['areas'])
                        if p.get('disable_global_seal'): areas['selo']=None
                        call('definir_areas',{'tema_id':tid,'formato':fmt,'areas':areas})
                    f['applied_plan']=args;f.pop('preview',None);f.pop('review',None);save(statepath,state)
                if not f.get('mounted'):
                    call('montar_formato',args)
                    if p.get('disable_global_seal'):
                        call('definir_areas',{'tema_id':tid,'formato':fmt,'areas':{'selo':None}})
                    f['mounted']=True;save(statepath,state)
                f['applied_plan']=args;save(statepath,state)
                if not f.get('review'):
                    f['review']=call('revisar_formato',{'tema_id':tid,'formato':fmt});save(statepath,state)
                if not f.get('preview'):
                    f['preview']=call('ver_encarte',{'tema_id':tid,'formato':fmt,'produtos':6,'destaque':True,'fotos':True,'salvar_em':str(folder/(fmt+'-completo.png'))});save(statepath,state)
                print(tid,fmt,'saved',flush=True)
            state['final']=call('ver_tema',{'tema_id':tid})
            state['status']='awaiting-visual-review';save(statepath,state)

if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--only');a.add_argument('--prepare',action='store_true');a.add_argument('--workers',type=int,default=1);args=a.parse_args()
    if args.prepare: prepare()
    elif args.workers>1:
        prepare()
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            tasks={pool.submit(run,p.parent.name):p.parent.name for p in sorted(OUT.glob('*/plano.json'))}
            for future,tid in tasks.items():
                try: future.result()
                except Exception as exc: print(tid,type(exc).__name__,str(exc),flush=True)
    else: run(args.only)
