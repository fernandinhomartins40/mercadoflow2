"""Resume local generation records and assemble/review/upload the 20-reference test."""
import argparse
from argparse import Namespace as N
import json
from pathlib import Path
import shutil
import sys

from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'skills/encartes-fieis/scripts'))
import encartes as e
import camadas as c
from encartes_mcp import MercadoFlowMCP

QUEUE = ROOT / 'data/encartes/designi/fila-geracao.json'
BATCH = ROOT / 'data/encartes/geracoes/designi-lote-001'


def item_for(identifier):
    return next(i for i in e.read_json(QUEUE)['items'] if i['id'] == identifier)


def asset(job, key, notes):
    raw = job / 'gerados' / (key + '.png')
    prompt = raw.with_suffix('.prompt.txt')
    kind, fmt = e.key_kind(key)
    selector = dict(job=str(job), asset=kind, format=fmt, element=key[9:] if kind == 'elemento' else None)
    _, state = e.load_job(job)
    if state['assets'].get(key, {}).get('status') == 'approved':
        return
    source = raw
    if kind == 'fundo':
        source = job / 'preparados' / (key + '.png')
        if not source.exists():
            c.export_size(N(file=str(raw), output=str(source), format=fmt))
    result, code = e.record(N(**selector, file=str(source), prompt_file=str(prompt)))
    if code:
        raise ValueError(key + ': ' + '; '.join(result['technical']['errors']))
    e.review(N(**selector, attempt=result['attempt'], decision='approved', reviewer='agent', notes=notes))


def assemble(identifier, notes):
    item = item_for(identifier)
    job = Path(item['job'])
    raw = job / 'gerados'
    elements = sorted(p.stem[9:] for p in raw.glob('elemento-*.png'))
    with Image.open(raw / 'selo.png') as seal:
        sw, sh = seal.size
    plan = {'elements': [{'id': k, 'description': 'Objeto solto identificado e gerado a partir da referencia; animavel.', 'animated': True} for k in elements], 'formats': {}}
    for fmt, (W, H) in e.FORMATS.items():
        width = min(0.76 if fmt == 'story' else 0.67, 0.275 * H / W * sw / sh)
        layers = []
        for n, k in enumerate(elements):
            layers.append({'id': k, 'cx': 0.96 if n % 2 == 0 else 0.04, 'cy': 0.08 if n % 2 == 0 else 0.97,
                           'width': 0.19 if fmt != 'tv' else 0.12, 'rotation': 0, 'opacity': 1})
        # One object can recur at the opposite corner; it remains one animation layer.
        # Plan ids must be unique, so repeated motifs are generated as separate internal components.
        plan['formats'][fmt] = {'width': W, 'height': H, 'layers': layers,
                               'seal': {'cx': 0.5, 'cy': 0.18, 'width': width, 'rotation': 0, 'opacity': 1}}
    plan_path = job / 'plano-teste-mcp.json'
    e.write_json(plan_path, plan)
    c.plan_job(N(job=str(job), file=str(plan_path)))
    for key in ['selo', *['fundo-' + f for f in e.FORMATS], *['elemento-' + k for k in elements]]:
        asset(job, key, notes)
    result, _ = c.deliver(N(job=str(job)))
    delivery = Path(result['root'])
    montage = Image.new('RGB', (1500, 520), '#e5e7eb')
    draw = ImageDraw.Draw(montage)
    for n, fmt in enumerate(e.FORMATS):
        with Image.open(delivery / 'previas' / (fmt + '.png')) as original:
            thumb = ImageOps.contain(original.convert('RGB'), (284, 474))
            montage.paste(thumb, (n * 300 + (300 - thumb.width) // 2, 25))
        draw.text((n * 300 + 10, 5), fmt, fill='black')
    montage.save(delivery / 'previas/visao-geral.jpg', quality=93)
    print(str(delivery))
    return delivery


def approve(identifier, notes):
    job = Path(item_for(identifier)['job'])
    result, _ = c.review_delivery(N(job=str(job), decision='approved', reviewer='agent', notes=notes))
    print(json.dumps(result, ensure_ascii=False))


def upload(identifier):
    item = item_for(identifier)
    job = Path(item['job'])
    _, state = e.load_job(job)
    errors = e.delivery_errors(job, state)
    if errors:
        raise ValueError('; '.join(errors))
    delivery = job / state['delivery']['root']
    upload_path = job / 'mcp/montagem.json'
    upload_path.parent.mkdir(parents=True, exist_ok=True)
    progress = e.read_json(upload_path) if upload_path.exists() else {'reference_id': identifier, 'formats': {}, 'calls': []}
    index = next(n + 1 for n, i in enumerate(e.read_json(QUEUE)['items']) if i['id'] == identifier)
    def save():
        e.write_json(upload_path, progress)
    with MercadoFlowMCP() as client:
        def call(name, args):
            response = client.call(name, args)
            progress['calls'].append({'name': name, 'arguments': args, 'response': response})
            save()
            return response
        call('guia_de_criacao', {})
        if not progress.get('theme_id'):
            title = ' '.join(item['title'].replace('PSD Editável', '').replace('Social Media', '').replace('Supermercado', '').split())
            theme = call('criar_tema', {'nome': f'[Teste Designi {index:02}] {title[:95]}', 'ocasiao': 'Black Friday' if 'Black Friday' in title else 'Ofertas'})
            progress['theme_id'] = theme['id']
            progress['page'] = theme['pagina']
            save()
        theme_id = progress['theme_id']
        current = call('ver_tema', {'tema_id': theme_id})
        if current['situacao'] != 'rascunho':
            raise ValueError('Este tema foi publicado; nao sera alterado pelo lote.')
        for fmt, (W, H) in e.FORMATS.items():
            signature = {k: v['sha256'] for k, v in state['delivery']['files'].items() if k.startswith(fmt + '/')}
            if progress['formats'].get(fmt, {}).get('hashes') != signature:
                # Full-canvas PNGs preserve zero-origin placement. Only the floating layer animates.
                layers = []
                for role in ('elementos', 'selo'):
                    path = delivery / fmt / (role + '.png')
                    with Image.open(path) as image:
                        bounds = image.getchannel('A').getbbox()
                    if not bounds:
                        continue
                    layers.append({'caminho': str(path), 'id': 'elementos-animaveis' if role == 'elementos' else 'selo-3d-estatico',
                                   'nome': 'Elementos animaveis' if role == 'elementos' else 'Selo da campanha (estatico)',
                                   'cx': 0.5, 'cy': 0.5, 'largura': 1, 'parado': role == 'selo'})
                with Image.open(delivery / fmt / 'selo.png') as image:
                    x0, y0, x1, y1 = image.getchannel('A').getbbox()
                areas = {'produtos': {'x': 0.06, 'y': 0.355, 'w': 0.88, 'h': 0.455},
                         'logo': {'x': 0.06, 'y': 0.855, 'w': 0.20, 'h': 0.075},
                         'rodape': {'x': 0.30, 'y': 0.855, 'w': 0.64, 'h': 0.075},
                         'selo': {'x': x0/W, 'y': y0/H, 'w': (x1-x0)/W, 'h': (y1-y0)/H}}
                custom_areas = job / 'areas-mcp.json'
                if custom_areas.exists():
                    areas.update(e.read_json(custom_areas).get(fmt, {}))
                call('montar_formato', {'tema_id': theme_id, 'formato': fmt, 'base': str(delivery / fmt / 'fundo.png'), 'elementos': layers, 'areas': areas})
                progress['formats'][fmt] = {'hashes': signature}
                save()
            review = call('revisar_formato', {'tema_id': theme_id, 'formato': fmt})
            progress['formats'][fmt]['review'] = review
            for guides in (True, False):
                target = job / 'mcp' / (fmt + ('-guias.jpg' if guides else '.jpg'))
                call('baixar_previa', {'tema_id': theme_id, 'formato': fmt, 'com_guias': guides, 'salvar_em': str(target)})
            save()
        # Choose high-contrast labels from a persisted, visually chosen palette.
        palette_file = job / 'paleta-mcp.json'
        palette = e.read_json(palette_file) if palette_file.exists() else {'etiqueta': '#FFC928', 'numero': '#151515', 'cartao': '#FFFFFF', 'nome': '#171717', 'faixa': '#FFBD16'}
        call('atualizar_tema', {'tema_id': theme_id, 'tags': ['teste-designi-20', 'designi-' + identifier], 'cores': palette,
            'animacoes': {'lista': ['respirar', 'entrada'], 'padrao': 'respirar', 'duracao': 8},
            'estilo': {'fonts': {'price': 'anton', 'name': 'barlow-condensed', 'text': 'inter'},
                       'tag': {'shape': 'rounded', 'currency': True, 'cents': 'super', 'shadow': True},
                       'card': {'style': 'solid', 'radius': 0.12, 'shadow': False},
                       'name': {'case': 'title', 'weight': 700, 'align': 'center'},
                       'footer': {'band': '#FFFFFF', 'bandOpacity': 0.92, 'color': '#1A1A1A', 'align': 'center'}}})
        progress['status'] = 'uploaded-awaiting-visual-review'
        progress['final'] = call('ver_tema', {'tema_id': theme_id})
        save()
    print(progress['page'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['assemble', 'approve', 'upload'])
    parser.add_argument('--id', required=True)
    parser.add_argument('--notes', default='')
    args = parser.parse_args()
    if args.action in ('assemble', 'approve') and not args.notes.strip():
        parser.error('Registrar observacoes concretas da revisao visual em --notes.')
    {'assemble': lambda: assemble(args.id, args.notes), 'approve': lambda: approve(args.id, args.notes), 'upload': lambda: upload(args.id)}[args.action]()


if __name__ == '__main__':
    main()
