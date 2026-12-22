"""Restrict offered presets to the ones that preserve the static background."""
from encartes_global_v3 import OUT,read,save
from encartes_mcp import MercadoFlowMCP

with MercadoFlowMCP() as m:
    m.call('guia_de_criacao')
    for path in sorted(OUT.glob('*/plano.json')):
        p=read(path);statepath=path.parent/'mcp.json';state=read(statepath)
        animation={'lista':['respirar','festa'],'padrao':'respirar','duracao':10}
        p['style']['animacoes']=animation
        result=m.call('atualizar_tema',{'tema_id':p['theme_id'],'animacoes':animation})
        state['calls'].append({'name':'atualizar_tema','arguments':{'tema_id':p['theme_id'],'animacoes':animation},'response':result})
        state['applied_style']=p['style']
        state['final']=m.call('ver_tema',{'tema_id':p['theme_id']})
        save(path,p);save(statepath,state)
        print(p['theme_id'],'static-background presets',flush=True)
