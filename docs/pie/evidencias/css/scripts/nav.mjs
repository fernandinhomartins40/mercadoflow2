import { createRequire } from 'node:module';
const require = createRequire('C:/Users/fusea/AppData/Local/Temp/claude/c--FuseDev-mercadoflow2/19456e3a-6453-4f9b-82ee-05da7c881fbc/scratchpad/pw/package.json');
const { chromium } = require('playwright-core');
const [BASE, OUT] = process.argv.slice(2);
const browser = await chromium.launch();
for (const [k, from, to] of [['nav-login-para-confere', '/login', '/confere/'], ['nav-confere-para-login', '/confere/', '/login']]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-BR', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.route('**/api/**', (r) => r.request().url().includes('/auth/me') ? r.fulfill({ status: 401, body: '{}' }) : r.fulfill({ status: 500, body: '{}' }));
  await page.goto(BASE + from, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate')); }, to);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${k}-m.png`, fullPage: true });
  await ctx.close();
}
await browser.close();
