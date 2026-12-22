"""Save the MCP's actual placement guides, resumably and without changing themes."""
from concurrent.futures import ThreadPoolExecutor
from encartes_global_v3 import OUT,read,save
from encartes_mcp import MercadoFlowMCP

def one(path):
    p=read(path);folder=path.parent;progress_path=folder/'guias-mcp.json'
    progress=read(progress_path) if progress_path.exists() else {}
    with MercadoFlowMCP() as m:
        m.call('guia_de_criacao')
        for fmt in p['formats']:
            if fmt in progress:continue
            state=read(folder/'mcp.json')
            if not state.get('formats',{}).get(fmt,{}).get('preview'):continue
            progress[fmt]=m.call('baixar_previa',{'tema_id':p['theme_id'],'formato':fmt,'com_guias':True,'salvar_em':str(folder/(fmt+'-guias.jpg'))})
            save(progress_path,progress)
    print(p['theme_id'],len(progress),'guides',flush=True)

if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(one,sorted(OUT.glob('*/plano.json'))))
