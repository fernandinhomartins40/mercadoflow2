"""Integrate elaborated generated bases into a prepared professional revision."""
import argparse,json,shutil,sys
from argparse import Namespace
from pathlib import Path
from PIL import Image
from encartes_professional_v2 import ROOT,run
sys.path.insert(0,str(ROOT/'skills/encartes-fieis/scripts'))
import camadas

if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--id',required=True);p.add_argument('--upload',action='store_true');a=p.parse_args()
 q=json.loads((ROOT/'data/encartes/designi/fila-geracao.json').read_text(encoding='utf-8'));item=next(i for i in q['items'] if i['id']==a.id);root=Path(item['job'])/'revisao-profissional-v2'
 plan_path=root/'plano.json';plan=json.loads(plan_path.read_text(encoding='utf-8'));history=root/'historico-fundos-iniciais';history.mkdir(exist_ok=True)
 corrected=bool(list((root/'fundos-gerados').glob('*-correcao-002.png')))
 for fmt in plan['formats']:
  dest=root/('fundos-preparados-corrigidos' if corrected else 'fundos-preparados')/('fundo-'+fmt+'.png')
  source=root/'fundos-gerados'/('fundo-'+fmt+'-correcao-002.png')
  if not source.exists():source=root/'fundos-gerados'/dest.name
  if not dest.exists():camadas.export_size(Namespace(file=str(source),output=str(dest),format=fmt))
  for name in ['fundo.png','previa-local.jpg','previa-remota.jpg','previa-guias.jpg']:
   source=root/fmt/name;target=history/fmt/name
   if source.exists() and not target.exists():target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
  plan['formats'][fmt]['base']=str(dest)
  shutil.copy2(dest,root/fmt/'fundo.png')
  with Image.open(dest) as im:canvas=im.convert('RGBA')
  for layer in plan['formats'][fmt]['elementos']:
   with Image.open(root/fmt/(layer['id']+'.png')) as im:canvas.alpha_composite(im.convert('RGBA'))
  canvas.convert('RGB').save(root/fmt/'previa-local.jpg',quality=94)
  for name in ['animacao-poses.json','previa-produtos.png','previa-animacao-a.png','previa-animacao-b.png']:
   path=root/fmt/name
   if path.exists():path.unlink()
 plan_path.write_text(json.dumps(plan,ensure_ascii=False,indent=2),encoding='utf-8')
 mp=root/'mcp.json'
 if mp.exists():
  d=json.loads(mp.read_text(encoding='utf-8'));backup=history/'mcp-anterior.json'
  if not backup.exists():shutil.copy2(mp,backup)
  d['formats']={};d.pop('status',None);mp.write_text(json.dumps(d,ensure_ascii=False,indent=2),encoding='utf-8')
 run(a.id,a.upload)
