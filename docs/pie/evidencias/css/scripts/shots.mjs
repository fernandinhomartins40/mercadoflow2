// Fotos de encarte, Bipaê e painel com a API simulada. Uso: node shots.mjs <base> <pasta-saida>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire('C:/Users/fusea/AppData/Local/Temp/claude/c--FuseDev-mercadoflow2/19456e3a-6453-4f9b-82ee-05da7c881fbc/scratchpad/pw/package.json');
const { chromium } = require('playwright-core');
const BASE = process.argv[2];
const OUT = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
const ME = { userId: 'u1', role: 'MARKET_OWNER', marketId: 'm1', email: 'dono@exemplo.com', name: 'Dono Teste', teamRole: 'DONO' };
const STATUS = { enabled: true, termsAccepted: true, termsVersion: 'v1', termsText: 'x', balance: 12, trialGranted: true, trialReads: 5, pricePerReadCents: 50, plans: [], certificate: null, pixAvailable: true, stripeAvailable: false, marketName: 'Mercado Teste', marketCnpj: null, manufacturerVisibility: false, manufacturerVisibilityAt: null };
const PX = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><rect width="1080" height="1350" fill="#c33"/></svg>');
const ENC = { title: 'Ofertas da semana', marketName: 'Mercado Teste', logoUrl: null, addressLine: 'Rua A, 10', phone: '4299999999', whatsapp: '42999999999', instagram: 'mercado', validFrom: '2026-10-20', validUntil: '2026-10-27', images: [{ format: 'feed', url: PX }], products: [{ name: 'Arroz 5 kg', detail: 'Tipo 1', price: 24.9, oldPrice: 29.9, unit: 'un' }, { name: 'Feijão 1 kg', price: 7.49 }], publishedAt: '2026-10-20' };
const cases = [
  { k: 'encarte', url: '/encarte/teste', logged: false },
  { k: 'confere-entrada', url: '/confere/', logged: false },
  { k: 'confere-inicio', url: '/confere/', logged: true },
  { k: 'confere-conta', url: '/confere/conta', logged: true },
  { k: 'login', url: '/login', logged: false },
  { k: 'painel-app', url: '/app', logged: true },
  { k: 'painel-assinatura', url: '/app/assinatura', logged: true },
];
const browser = await chromium.launch();
const cssReport = {};
for (const vp of [{ k: 'm', width: 390, height: 844 }, { k: 'd', width: 1440, height: 900 }]) {
  for (const c of cases) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'pt-BR', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const css = [];
    page.on('response', (r) => { if (r.url().endsWith('.css')) css.push(r.url().split('/').pop()); });
    await page.route('**/api/**', (r) => {
      const u = r.request().url();
      if (u.includes('/v1/auth/me')) return c.logged ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ME) }) : r.fulfill({ status: 401, body: '{}' });
      if (u.includes('/public/encartes/')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENC) });
      if (u.endsWith('/status')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(STATUS) });
      return r.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    });
    try { await page.goto(BASE + c.url, { waitUntil: 'networkidle', timeout: 30000 }); } catch {}
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${c.k}-${vp.k}.png`, fullPage: true });
    cssReport[`${c.k}-${vp.k}`] = css;
    await ctx.close();
  }
}
fs.writeFileSync(`${OUT}/css-carregado.json`, JSON.stringify(cssReport, null, 2));
await browser.close();
console.log(JSON.stringify(cssReport));
