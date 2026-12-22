"""Compare MCP previews with approved local layers and build a review sheet."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageOps, ImageStat
from encartes_batch import item_for


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--id', required=True)
    parser.add_argument('--approve', action='store_true')
    parser.add_argument('--notes', default='')
    args = parser.parse_args()
    if args.approve and not args.notes.strip():
        parser.error('Registrar a revisao visual das cinco previas em --notes.')
    job = Path(item_for(args.id)['job'])
    state = json.loads((job / 'job.json').read_text(encoding='utf-8'))
    path = job / 'mcp/montagem.json'
    progress = json.loads(path.read_text(encoding='utf-8'))
    root = job / state['delivery']['root']
    formats = ['story', 'post', 'square', 'a4', 'tv']
    if set(progress.get('formats', {})) != set(formats):
        raise ValueError('Terminar os cinco formatos antes da revisao remota.')
    montage = Image.new('RGB', (1500, 1020), '#e5e7eb')
    draw = ImageDraw.Draw(montage)
    checks = {}
    for col, fmt in enumerate(formats):
        review = progress['formats'][fmt]['review']
        W, H = review['tamanho_px']['largura'], review['tamanho_px']['altura']
        regions = review['areas']
        occupancy = {}
        for role in ['elementos', 'selo']:
            with Image.open(root / fmt / (role + '.png')) as image:
                alpha = image.getchannel('A')
                occupancy[role] = {}
                for region in ['produtos', 'logo', 'rodape']:
                    r = regions[region]
                    box = (round(r['x']*W), round(r['y']*H), round((r['x']+r['w'])*W), round((r['y']+r['h'])*H))
                    cropped = alpha.crop(box)
                    histogram = cropped.histogram()
                    occupancy[role][region] = {
                        'max_alpha': cropped.getextrema()[1],
                        'visible_pixel_fraction': round(sum(histogram[16:]) / (cropped.width*cropped.height), 6),
                    }
        with Image.open(root / 'previas' / (fmt + '.png')) as local, Image.open(job / 'mcp' / (fmt + '.jpg')) as remote:
            expected = local.convert('RGB').resize(remote.size, Image.Resampling.BICUBIC)
            mean_error = sum(ImageStat.Stat(ImageChops.difference(expected, remote.convert('RGB'))).mean) / 3
        checks[fmt] = {'occupancy': occupancy, 'remote_local_mean_pixel_error': round(mean_error, 3)}
        for row, guides in enumerate([True, False]):
            image_path = job / 'mcp' / (fmt + ('-guias.jpg' if guides else '.jpg'))
            with Image.open(image_path) as image:
                thumb = ImageOps.contain(image.convert('RGB'), (284, 470))
                montage.paste(thumb, (col*300+(300-thumb.width)//2, row*510+25))
            draw.text((col*300+8, row*510+5), fmt + (' guias' if guides else ' final'), fill='black')
    sheet = job / 'mcp/revisao-cinco-formatos.jpg'
    montage.save(sheet, quality=93)
    report = {'reviewer': 'agent' if args.approve else None, 'notes': args.notes, 'checks': checks,
              'geometry_warning': 'O MCP usa o canvas transparente completo para colisao. A ocupacao acima usa pixels alfa reais.'}
    (job / 'mcp/comparacao-local-remota.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    if args.approve:
        for fmt, check in checks.items():
            if check['remote_local_mean_pixel_error'] > 5:
                raise ValueError(fmt + ': previa remota difere da montagem local.')
            for role in ['elementos', 'selo']:
                if check['occupancy'][role]['produtos']['visible_pixel_fraction'] > 0:
                    raise ValueError(fmt + ': camada invade a area de produtos.')
        progress['status'] = 'reviewed-draft'
        progress['visual_review'] = report
        path.write_text(json.dumps(progress, ensure_ascii=False, indent=2), encoding='utf-8')
        (job / 'mcp/revisao-visual.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(str(sheet))
    print(json.dumps(checks, ensure_ascii=False))


if __name__ == '__main__':
    main()
