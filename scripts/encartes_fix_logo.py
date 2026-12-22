"""Move the reserved logo area when a visible ornament overlaps it."""
import json
from pathlib import Path
from PIL import Image
from encartes_batch import item_for
from encartes_mcp import MercadoFlowMCP

IDS = ['13506680', '13752869', '14016870', '14014374', '14016869', '14014381']
with MercadoFlowMCP() as client:
    for identifier in IDS:
        job = Path(item_for(identifier)['job'])
        p = job / 'mcp/montagem.json'
        data = json.loads(p.read_text(encoding='utf-8'))
        state = json.loads((job/'job.json').read_text(encoding='utf-8'))
        root = job/state['delivery']['root']
        for fmt, entry in data['formats'].items():
            r = entry['review']['areas']['logo']
            with Image.open(root/fmt/'elementos.png') as image:
                W,H=image.size
                box=(round(r['x']*W),round(r['y']*H),round((r['x']+r['w'])*W),round((r['y']+r['h'])*H))
                c=image.getchannel('A').crop(box)
                frac=sum(c.histogram()[32:])/(c.width*c.height)
            if frac <= .0001:
                continue
            response=client.call('definir_areas',{'tema_id':data['theme_id'],'formato':fmt,'areas':{'logo':{'x':.14,'y':.855,'w':.14,'h':.075}}})
            entry['review']=response
            for guides in (True,False):
                dest=job/'mcp'/(fmt+('-guias.jpg' if guides else '.jpg'))
                client.call('baixar_previa',{'tema_id':data['theme_id'],'formato':fmt,'com_guias':guides,'salvar_em':str(dest)})
            data.setdefault('area_adjustments',[]).append({'format':fmt,'before':r,'after':{'x':.14,'y':.855,'w':.14,'h':.075},'reason':'Evitar sobreposicao da moeda na area da logo'})
            p.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
            print(identifier,fmt,'logo ajustada',flush=True)
