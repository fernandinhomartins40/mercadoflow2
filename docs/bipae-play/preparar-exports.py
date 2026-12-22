"""Exporta os materiais existentes sem redesenhar a interface ou cortar conteúdo."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'upload'
OUT.mkdir(exist_ok=True)
Image.open(ROOT / 'icon-512.png').convert('RGBA').save(OUT / 'icon-512.png')
Image.open(ROOT / 'feature-graphic.png').convert('RGB').save(OUT / 'feature-graphic-original.png')
if (ROOT / 'feature-graphic-ia-original.png').exists():
    Image.open(ROOT / 'feature-graphic-ia-original.png').convert('RGB').resize(
        (1024, 500), Image.Resampling.LANCZOS
    ).save(OUT / 'feature-graphic-ia.png')
for source, target in [('02-entrada.png', '01-entrada.png'), ('04-contar.png', '02-contar.png')]:
    shot = Image.open(ROOT / 'screenshots' / source).convert('RGB')
    shot.thumbnail((1080, 1920), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (1080, 1920), '#edf4ef')
    canvas.paste(shot, ((1080-shot.width)//2, (1920-shot.height)//2))
    canvas.save(OUT / target)
    print(target, canvas.size, canvas.mode)
