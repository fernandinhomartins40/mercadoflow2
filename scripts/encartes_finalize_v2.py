"""Audit completed MCP revisions and curate cropped, editable delivery assets."""
from pathlib import Path
from PIL import Image,ImageChops,ImageDraw,ImageOps,ImageStat
import json,os,shutil

ROOT=Path(__file__).resolve().parents[1]
QUEUE=ROOT/'data/encartes/designi/fila-geracao.json'
OUT=ROOT/'data/encartes/entregas/designi-lote-001-revisao-v2'
FORMATS={'story':(1080,1920),'post':(1080,1350),'square':(1080,1080),'a4':(2480,3508),'tv':(1920,1080)}

def link(source,target):
 target.parent.mkdir(parents=True,exist_ok=True)
 if target.exists():
  if source.read_bytes()==target.read_bytes():return
  target.unlink()
 try:os.link(source,target)
 except OSError:shutil.copy2(source,target)

def main():
 queue=json.loads(QUEUE.read_text(encoding='utf-8'));OUT.mkdir(parents=True,exist_ok=True)
 reports=[];lines=['# Revisão profissional — 20 temas','','Selo 3D recortado ao emblema, objetos animáveis em arquivos individuais e fundos estáticos em cinco formatos. Os temas foram atualizados nos mesmos IDs pelo MCP.','','| Nº | Tema no painel | Arquivos locais |','|---:|---|---|']
 overview=Image.new('RGB',(1800,3250),'#E7E9EE');draw=ImageDraw.Draw(overview)
 for n,item in enumerate(queue['items']):
  root=Path(item['job'])/'revisao-profissional-v2';cfg=json.loads((root/'plano.json').read_text(encoding='utf-8'));mp=root/'mcp.json';m=json.loads(mp.read_text(encoding='utf-8'))
  if not m.get('status') or len(m['formats'])!=5:raise ValueError(item['id']+': terminar envio')
  before=m['before'];final=m['final'];assert final['id']==before['id']==cfg['theme_id']
  assert final['situacao']==before['situacao'],'Estado de publicacao alterado'
  title=final['nome'];folder=OUT/(f'{n+1:02}-'+item['id']);checks={}
  animated=[l for l in cfg['formats']['tv']['elementos'] if not l['parado']]
  for f,size in FORMATS.items():
   spec=cfg['formats'][f];remote=next(x for x in final['formatos'] if x['formato']==f)
   assert [x['id'] for x in remote['enfeites']]==[x['id'] for x in spec['elementos']]
   assert all(x['parado']==(x['id']=='selo-3d') for x in remote['enfeites'])
   with Image.open(root/f/'fundo.png') as im:
    assert im.size==size and im.convert('RGBA').getchannel('A').getextrema()==(255,255)
   assert (root/f/'fundo.png').stat().st_size<=25*1024*1024
   link(root/f/'fundo.png',folder/'fundos'/(f+'.png'))
   W,H=size;collisions={}
   for layer in spec['elementos']:
    with Image.open(root/f/(layer['id']+'.png')) as im:
     alpha=im.getchannel('A')
     for role in ['produtos','logo','rodape']:
      r=spec['areas'][role];a=alpha.crop((round(r['x']*W),round(r['y']*H),round((r['x']+r['w'])*W),round((r['y']+r['h'])*H)));fraction=sum(a.histogram()[32:])/(a.width*a.height)
      if fraction>.0001:raise ValueError(f'{item["id"]}/{f}/{layer["id"]}/{role}: colisao')
   with Image.open(root/f/'previa-local.jpg') as local,Image.open(root/f/'previa-remota.jpg') as rem:
    error=sum(ImageStat.Stat(ImageChops.difference(local.convert('RGB').resize(rem.size,Image.Resampling.BICUBIC),rem.convert('RGB'))).mean)/3
    assert error<5,(item['id'],f,error)
   poses=json.loads((root/f/'animacao-poses.json').read_text())
   assert poses['base'][0]==poses['base'][1] and poses['selo-3d'][0]==poses['selo-3d'][1]
   motion=[v for k,v in poses.items() if k not in ['base','selo-3d']]
   assert all(v[0]!=v[1] for v in motion)
   if len(motion)>1:assert len({json.dumps(v,sort_keys=True) for v in motion})==len(motion)
   checks[f]={'size':list(size),'visible_collisions':0,'remote_pixel_error':round(error,3),'independent_motion':True}
  assert final['estilo']['tag']['shape']==cfg['style']['estilo']['tag']['shape']
  assert final['estilo']['card']['opacity']==cfg['style']['estilo']['card']['opacity']
  link(root/'masters/selo.png',folder/'selo-3d.png')
  for l in animated:link(Path(l['caminho']),folder/'elementos'/(l['id']+'.png'))
  (folder/'posicionamento.json').write_text(json.dumps(cfg,ensure_ascii=False,indent=2),encoding='utf-8')
  report={'id':item['id'],'theme_id':cfg['theme_id'],'page':cfg['page'],'formats':checks,'animated_objects':len(animated),'style':cfg['style'],'cropped_badge':True,'publication_unchanged':True,'status':'reviewed-professional-v2'}
  (root/'revisao-final.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');m['status']='reviewed-professional-v2';mp.write_text(json.dumps(m,ensure_ascii=False,indent=2),encoding='utf-8');reports.append(report)
  x=n%4*450;y=n//4*650;draw.text((x+8,y+8),f'{n+1:02} '+title[:46],fill='#172033')
  for k,f in enumerate(['post','tv']):
   source=root/f/'previa-produtos.png'
   with Image.open(source) as im:
    thumb=ImageOps.contain(im.convert('RGB'),(425,390 if k==0 else 225));overview.paste(thumb,(x+(450-thumb.width)//2,y+30+(400 if k else 0)))
   link(source,folder/'previas'/('com-produtos-'+f+'.png'))
  lines.append(f'| {n+1:02} | [{title}]({cfg["page"]}) | [{folder.name}]({folder.as_posix()}) |')
  item['revision']='professional-v2';item['revision_path']=str(root);item['generation_status']='completed';item['notes']='MCP revisado: selo3D recortado, objetos individuais, layouts e etiquetas por identidade.'
 overview.save(OUT/'visao-geral-com-produtos.jpg',quality=92)
 (OUT/'INDICE-TEMAS.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
 (OUT/'LEIA-ME.md').write_text('''# Arquivos editáveis

Cada pasta corresponde ao mesmo tema já configurado no painel.
- selo-3d.png: master transparente recortado ao próprio emblema.
- elementos/: um PNG recortado por objeto, para mover e animar separadamente.
- fundos/: cinco PNGs opacos nas dimensões finais.
- previas/: produtos e marca de demonstração; não fazem parte do fundo.
- posicionamento.json: registro da montagem automática feita pelo agente.

Não usar as prévias como fonte de camadas. O painel já contém o posicionamento; os PNGs recortados permitem alterações sem margens gigantes. Fundos e selo ficam estáticos; objetos animam individualmente. As prévias com etiquetas usam a paleta do tema; o editor de mercados também oferece o modo automático de cores.
''',encoding='utf-8')
 summary={'themes':len(reports),'formats':len(reports)*5,'animated_objects':sum(r['animated_objects'] for r in reports),'reports':reports}
 (OUT/'relatorio.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf-8');QUEUE.write_text(json.dumps(queue,ensure_ascii=False,indent=2),encoding='utf-8')
 print(json.dumps({'themes':len(reports),'formats':len(reports)*5,'folder':str(OUT)},ensure_ascii=False))

if __name__=='__main__':main()
