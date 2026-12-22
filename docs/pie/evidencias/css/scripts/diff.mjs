// Compara as fotos de antes e depois pixel a pixel (no navegador, via canvas).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('C:/Users/fusea/AppData/Local/Temp/claude/c--FuseDev-mercadoflow2/19456e3a-6453-4f9b-82ee-05da7c881fbc/scratchpad/pw/package.json');
const { chromium } = require('playwright-core');
const [A, B] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const f of fs.readdirSync(A).filter((x) => x.endsWith('.png'))) {
  const a = 'data:image/png;base64,' + fs.readFileSync(`${A}/${f}`).toString('base64');
  const b = 'data:image/png;base64,' + fs.readFileSync(`${B}/${f}`).toString('base64');
  const r = await page.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) return `tamanho diferente ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}`;
    const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
    const da = px(ia), db = px(ib); let n = 0, minY = 1e9, maxY = -1;
    for (let i = 0; i < da.length; i += 4) if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2]) { n++; const y = Math.floor(i / 4 / ia.width); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    return n === 0 ? `idêntico (${ia.width}x${ia.height})` : `${n} px diferentes, linhas ${minY}-${maxY}`;
  }, [a, b]);
  console.log(f.padEnd(28), r);
}
await browser.close();
