"""Package current version without changing historical deliveries."""
import json
import shutil
from pathlib import Path
from encartes_global_v3 import OUT,ROOT,read,save
DEST=ROOT/'data/encartes/entregas/revisao-global-v3'

def deliver():
    inventory={t['id']:t for t in read(OUT/'inventario.json')}
    publication=ROOT/'data/encartes/publicacao-producao/depois.json'
    live={t['id']:t for t in read(publication)} if publication.exists() else {}
    rows=[];report=[]
    for path in sorted(OUT.glob('*/plano.json')):
        p=read(path);tid=p['theme_id'];target=DEST/tid
        target.mkdir(parents=True,exist_ok=True)
        state=read(path.parent/'mcp.json') if (path.parent/'mcp.json').exists() else {}
        for fmt,args in p['formats'].items():
            folder=target/'fundos';folder.mkdir(exist_ok=True)
            source=Path(args['base']);dest=folder/(fmt+'.png')
            if not dest.exists():shutil.copy2(source,dest)
            for el in args['elementos']:
                folder=target/('selo' if el.get('parado') else 'elementos');folder.mkdir(exist_ok=True)
                dest=folder/(el['id']+'.png')
                if not dest.exists():shutil.copy2(el['caminho'],dest)
            preview=path.parent/(fmt+'-completo.png')
            if preview.exists():
                folder=target/'previas';folder.mkdir(exist_ok=True);shutil.copy2(preview,folder/preview.name)
            guide=path.parent/(fmt+'-guias.jpg')
            if guide.exists():
                folder=target/'previas';folder.mkdir(exist_ok=True);shutil.copy2(guide,folder/guide.name)
        save(target/'posicionamento.json',p)
        title=live.get(tid,inventory[tid])['nome'];status=live.get(tid,inventory[tid])['situacao']
        previews=len(list((target/'previas').glob('*.png'))) if (target/'previas').exists() else 0
        report.append({'id':tid,'nome':title,'situacao_original':inventory[tid]['situacao'],'situacao_atual':live.get(tid,{}).get('situacao',state.get('final',{}).get('situacao')),'previews':previews,'mcp_status':state.get('status'),'page':p['page']})
        rows.append(f"| [{title}]({p['page']}) | {status} | {previews}/5 | [{tid}](./{tid}) |")
    DEST.mkdir(parents=True,exist_ok=True)
    (DEST/'INDICE.md').write_text('# Revisão global dos temas — v3\n\nFundos estáticos nos cinco formatos, selo 3D recortado e objetos individuais. As prévias usam os produtos de demonstração do próprio aplicativo.\n\n| Tema | Situação atual | Prévias | Arquivos |\n|---|---|---|---|\n'+'\n'.join(rows)+'\n',encoding='utf-8')
    save(DEST/'relatorio.json',report)
    for name in ('MCP-VERIFICADO.md','verificacao-final.json','audit.json','animacoes-default.json'):
        if (OUT/name).exists():shutil.copy2(OUT/name,DEST/name)
    print(json.dumps({'themes':len(report),'previews':sum(r['previews'] for r in report),'folder':str(DEST)}))

if __name__=='__main__':deliver()
