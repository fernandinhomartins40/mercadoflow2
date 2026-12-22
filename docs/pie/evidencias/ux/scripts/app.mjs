// Telas logadas com a API fora (fixture só no teste: /auth/me simulado, o resto abortado ou 500).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const BASE = process.argv[2] || 'http://127.0.0.1:5179';
const TAG = process.argv[3] || 'depois';
const MODE = process.argv[4] || 'rede'; // rede | 500
const OUT = 'C:/FuseDev/mercadoflow2/docs/pie/evidencias/ux';
const ME = { userId: 'u-teste', role: 'MARKET_OWNER', marketId: 'm-teste', email: 'dono@exemplo.com', name: 'Dono Teste', teamRole: 'DONO' };
const pages = ['/app', '/app/decidir', '/app/lista-compras', '/app/compras-digitais', '/app/produtos', '/app/contar', '/app/promocoes', '/app/encartes', '/app/mapa-loja', '/app/pdvs', '/app/assinatura', '/app/planos', '/app/equipe', '/app/integracoes', '/app/configuracoes', '/app/perguntar'];
const browser = await chromium.launch();
const results = [];
for (const vp of [{ k: 'm', width: 390, height: 844 }, { k: 'd', width: 1440, height: 900 }]) {
  for (const url of (vp.k === 'm' ? pages : ['/app', '/app/decidir', '/app/lista-compras', '/app/assinatura'])) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'pt-BR' });
    const page = await ctx.newPage();
    await page.route('**/api/**', (r) => {
      const u = r.request().url();
      if (u.includes('/v1/auth/me')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ME) });
      if (MODE === '500') return r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ timestamp: 'x', error: 'internal_error', message: 'Ocorreu um erro no servidor.', userMessage: 'Ocorreu um erro no servidor. O sistema tentara novamente automaticamente. Se persistir, contacte o suporte.' }) });
      return r.abort('connectionrefused');
    });
    try { await page.goto(BASE + url, { waitUntil: 'networkidle', timeout: 45000 }); } catch {}
    await page.waitForTimeout(4000);
    const info = await page.evaluate(() => {
      const doc = document.documentElement;
      const text = document.body.innerText;
      const pick = (re) => [...new Set(text.split('\n').map((l) => l.trim()).filter((l) => re.test(l)))].slice(0, 8);
      const spinners = [...document.querySelectorAll('.animate-spin')].filter((e) => e.getBoundingClientRect().width > 0).length;
      return {
        final: location.pathname,
        overflowX: doc.scrollWidth > doc.clientWidth + 1 ? `${doc.scrollWidth}>${doc.clientWidth}` : null,
        height: doc.scrollHeight,
        tecnico: pick(/Network Error|timeout of|status code|internal_error|validation_error|undefined|NaN|null\b/),
        erros: pick(/Não foi possível|Erro|Falha|não respond|Sem conexão|Demorou|instabilidade|Tente de novo/i),
        vazios: pick(/^(Nenhum|Nenhuma|Ainda não|Sem |0 produtos)/),
        carregando: pick(/Carregando/),
        spinners,
      };
    });
    const name = `${TAG}-logado-${MODE}-${url.replace(/\//g, '_').replace(/^_/, '')}-${vp.k}.png`;
    await page.screenshot({ path: path.join(OUT, name), fullPage: vp.k === 'm' ? false : true });
    results.push({ url, vp: vp.k, shot: name, ...info });
    console.log(`\n### ${url} [${vp.k}] -> ${info.final} overflowX=${info.overflowX} altura=${info.height} spinners=${info.spinners}`);
    for (const k of ['tecnico', 'erros', 'vazios', 'carregando']) if (info[k].length) console.log(`  ${k}:`, JSON.stringify(info[k]));
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(path.join(OUT, `${TAG}-logado-${MODE}.json`), JSON.stringify(results, null, 2));
