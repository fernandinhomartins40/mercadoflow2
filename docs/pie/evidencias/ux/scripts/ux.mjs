// Auditoria UX: roda contra o frontend local, sem backend.
// Fixtures de rede ficam SÓ neste script de teste (page.route); a aplicação não é alterada.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.argv[2] || 'http://127.0.0.1:5179';
const TAG = process.argv[3] || 'depois';
const OUT = 'C:/FuseDev/mercadoflow2/docs/pie/evidencias/ux';
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = { m: { width: 390, height: 844 }, d: { width: 1440, height: 900 } };
const results = [];

const audit = async (page) => page.evaluate(() => {
  const doc = document.documentElement;
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const inputs = [...document.querySelectorAll('input:not([type=hidden]), select, textarea')].filter(vis);
  const unlabeled = inputs.filter((el) => {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
    if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false;
    if (el.closest('label')) return false;
    return true;
  }).map((el) => `${el.tagName.toLowerCase()}[${el.type || ''}]#${el.id || ''} name=${el.name || ''} ph=${el.placeholder || ''}`);
  const clickables = [...document.querySelectorAll('a[href], button, [role=button], input[type=checkbox], input[type=radio]')].filter(vis);
  const small = clickables.filter((el) => { const r = el.getBoundingClientRect(); return r.height < 32 || r.width < 32; })
    .map((el) => `${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
  const nameless = clickables.filter((el) => !(el.innerText || '').trim() && !el.getAttribute('aria-label') && !el.getAttribute('title') && !el.querySelector('img[alt]'))
    .map((el) => el.outerHTML.slice(0, 90));
  const imgsNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
  return {
    title: document.title,
    h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.trim()).slice(0, 3),
    overflowX: doc.scrollWidth > doc.clientWidth + 1 ? `${doc.scrollWidth}>${doc.clientWidth}` : null,
    height: doc.scrollHeight,
    unlabeled, smallTargets: small.slice(0, 15), smallCount: small.length, nameless: nameless.slice(0, 8), imgsNoAlt,
    alerts: [...document.querySelectorAll('[role=alert], .text-red-600, [style*="991b1b"], .error, .login-error')].map((e) => e.innerText.trim()).filter(Boolean).slice(0, 5),
  };
});

const run = async (browser, { name, url, vp = 'm', routes = async () => {}, act = null }) => {
  const ctx = await browser.newContext({ viewport: VIEWPORTS[vp], locale: 'pt-BR' });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });
  await routes(page);
  const t0 = Date.now();
  let error = null;
  try {
    await page.goto(BASE + url, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(800);
    if (act) await act(page);
  } catch (e) { error = String(e).slice(0, 200); }
  const finalUrl = page.url().replace(BASE, '');
  let info = {};
  try { info = await audit(page); } catch (e) { info = { auditError: String(e).slice(0, 120) }; }
  const shot = `${TAG}-${name}-${vp}.png`;
  try { await page.screenshot({ path: path.join(OUT, shot), fullPage: true }); } catch {}
  results.push({ name, vp, url, finalUrl, ms: Date.now() - t0, error, shot, consoleErrors: consoleErrors.slice(0, 5), ...info });
  await ctx.close();
};

// API fora do ar: toda chamada /api é abortada (como servidor desligado).
const apiDown = async (page) => { await page.route('**/api/**', (r) => r.abort('connectionrefused')); };
// Fixture de teste: o 400 que o GlobalExceptionHandler devolve para @Valid (formato real de errorBody()).
const registerValidation = async (page) => {
  await page.route('**/api/**', (r) => {
    const u = r.request().url();
    if (u.includes('/v1/plans')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
      { code: 'FREE', name: 'Gratuito', monthlyPriceCents: 0, highlights: ['1 caixa'] },
      { code: 'ESSENCIAL', name: 'Essencial', monthlyPriceCents: 19700, highlights: ['3 caixas'] }]) });
    if (u.includes('/v1/auth/register')) return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({
      timestamp: '2026-10-22T10:00:00', error: 'validation_error',
      message: 'Validation failed for argument [0] in public org.springframework.http.ResponseEntity<com.pdv2cloud.model.dto.RegisterResponse> com.pdv2cloud.controller.AuthController.register(com.pdv2cloud.model.dto.RegisterRequest): [Field error in object \'registerRequest\' on field \'marketPhone\': rejected value [119]]',
      userMessage: 'Telefone deve ter DDD e número' }) });
    return r.abort('connectionrefused');
  });
};
const login502 = async (page) => {
  await page.route('**/api/**', (r) => r.request().url().includes('/v1/auth/login')
    ? r.fulfill({ status: 502, contentType: 'text/html', body: '<html><body>502 Bad Gateway</body></html>' })
    : r.abort('connectionrefused'));
};
const encarteOk = async (page) => {
  await page.route('**/api/**', (r) => r.request().url().includes('/v1/public/encartes/') ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
    title: 'Ofertas do fim de semana', marketName: 'Mercado Exemplo da Esquina com Nome Bem Comprido', logoUrl: null,
    addressLine: 'Rua das Laranjeiras, 1234 - Centro - Cidade Grande/SP', phone: '(11) 3333-4444', whatsapp: '11999998888', instagram: '@mercadoexemplo',
    validFrom: '2026-10-22', validUntil: '2026-10-26', images: [],
    products: [{ name: 'Arroz Tipo 1 Pacote 5 kg Marca Exemplo', price: 24.9, oldPrice: 29.9, unit: 'un' }, { name: 'Feijão Carioca 1 kg', price: 7.49, unit: 'un' }],
    publishedAt: '2026-10-22' }) }) : r.abort('connectionrefused'));
};
const encarte404 = async (page) => {
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'not_found', message: 'Encarte não encontrado', userMessage: 'O recurso solicitado nao foi encontrado.' }) }));
};

const fillRegister = async (page) => {
  await page.fill('#reg-market', 'Mercado Teste');
  await page.fill('#reg-cnpj', '11222333000181');
  await page.fill('#reg-name', 'Fulano de Tal');
  await page.fill('#reg-phone', '11987654321');
  await page.fill('#reg-email', 'teste@exemplo.com');
  await page.fill('#reg-password', 'Mercado#2026xy');
  await page.fill('#reg-confirm', 'Mercado#2026xy');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1500);
};
const submitLogin = async (page) => {
  await page.fill('#f-login-1', 'dono@exemplo.com');
  await page.fill('#f-login-2', 'SenhaQualquer#1');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1500);
};

const browser = await chromium.launch();
const scenarios = [];
for (const vp of ['m', 'd']) {
  scenarios.push({ name: 'landing', url: '/', vp, routes: apiDown });
  scenarios.push({ name: 'login', url: '/login', vp, routes: apiDown });
  scenarios.push({ name: 'cadastro', url: '/register', vp, routes: apiDown });
  scenarios.push({ name: 'encarte-ok', url: '/encarte/ofertas-teste', vp, routes: encarteOk });
}
scenarios.push({ name: 'landing-planos', url: '/#planos', vp: 'm', routes: apiDown, act: async (p) => { await p.locator('#planos').scrollIntoViewIfNeeded(); } });
scenarios.push({ name: 'login-api-fora', url: '/login', vp: 'm', routes: apiDown, act: submitLogin });
scenarios.push({ name: 'login-502', url: '/login', vp: 'm', routes: login502, act: submitLogin });
scenarios.push({ name: 'cadastro-api-fora', url: '/register', vp: 'm', routes: apiDown, act: fillRegister });
scenarios.push({ name: 'cadastro-validacao', url: '/register', vp: 'm', routes: registerValidation, act: fillRegister });
scenarios.push({ name: 'encarte-api-fora', url: '/encarte/ofertas-teste', vp: 'm', routes: apiDown });
scenarios.push({ name: 'encarte-404', url: '/encarte/nao-existe', vp: 'm', routes: encarte404 });
scenarios.push({ name: 'app-sem-sessao', url: '/app', vp: 'm', routes: apiDown });
scenarios.push({ name: 'planos-logado-sem-sessao', url: '/app/planos', vp: 'm', routes: apiDown });
scenarios.push({ name: 'parear-agente', url: '/parear-agente?code=ABC123', vp: 'm', routes: apiDown });
scenarios.push({ name: 'convite', url: '/aceitar-convite?token=abc', vp: 'm', routes: apiDown });
scenarios.push({ name: 'confere', url: '/confere/', vp: 'm', routes: apiDown });
scenarios.push({ name: 'download-agente', url: '/download-agente', vp: 'm', routes: apiDown });

for (const s of scenarios) await run(browser, s);
await browser.close();
fs.writeFileSync(path.join(OUT, `${TAG}-resultados.json`), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(`\n### ${r.name} [${r.vp}] ${r.url} -> ${r.finalUrl} (${r.ms}ms)${r.error ? ' ERRO ' + r.error : ''}`);
  console.log(`h1=${JSON.stringify(r.h1)} overflowX=${r.overflowX} altura=${r.height} imgsSemAlt=${r.imgsNoAlt} alvos<32px=${r.smallCount}`);
  if (r.unlabeled?.length) console.log('sem label:', r.unlabeled);
  if (r.alerts?.length) console.log('alertas:', r.alerts);
  if (r.nameless?.length) console.log('sem nome acessível:', r.nameless);
  if (r.smallTargets?.length) console.log('alvos pequenos:', r.smallTargets.slice(0, 6));
}
