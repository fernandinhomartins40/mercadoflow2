// Serviço interno do WhatsApp por QR Code. Só o backend do MercadoFlow fala com ele, pela rede interna do Docker.
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { Session, SendError, sign } = require('./session');

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function createService({ token, dir, engine, callback, maxSessions = 15, options, log = console.log }) {
  if (!token || token.length < 32) throw new Error('WHATSAPP_SERVICE_TOKEN ausente ou curto (mínimo de 32 caracteres)');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sessions = new Map();
  const hash = (s) => crypto.createHash('sha256').update(s).digest();
  const expected = hash(`Bearer ${token}`);

  // Avisa o backend, com assinatura. Tenta de novo por alguns minutos (o backend reinicia a cada publicação).
  async function emit(id, event) {
    const body = JSON.stringify({ market: id, ...event });
    for (const wait of [0, 2_000, 10_000, 30_000, 60_000, 120_000, 300_000]) {
      if (wait) await new Promise((r) => setTimeout(r, wait).unref());
      const ts = String(Date.now());
      try {
        const r = await fetch(callback, {
          method: 'POST', body, signal: AbortSignal.timeout(20_000),
          headers: { 'content-type': 'application/json', 'x-mf-timestamp': ts, 'x-mf-signature': sign(token, ts, body) },
        });
        if (r.ok) return;
        log(`aviso ${event.type} recusado: HTTP ${r.status}`);
        if (r.status === 400) return;
      } catch (e) {
        log(`aviso ${event.type} não chegou: ${e.message}`);
      }
    }
  }

  const get = (id) => {
    if (!sessions.has(id)) sessions.set(id, new Session(id, { dir, engine, onEvent: emit, options, log }));
    return sessions.get(id);
  };
  const open = () => [...sessions.values()].filter((s) => s.wanted).length;

  // Reabre quem já estava conectado, um de cada vez para não pesar na subida.
  const known = fs.readdirSync(dir).filter((n) => UUID.test(n));
  known.map(get).filter((s) => s.data.paired).forEach((s, i) => { s.wanted = true; s.state = 'iniciando'; setTimeout(() => { if (s.wanted) s.start(); }, i * 1_500).unref(); });

  const read = (req) => new Promise((resolve, reject) => {
    let size = 0;
    const parts = [];
    req.on('data', (c) => { size += c.length; if (size > 32_000) { reject(new SendError('pedido_invalido', 'Pedido grande demais')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { reject(new SendError('pedido_invalido', 'JSON inválido')); } });
    req.on('error', reject);
  });

  const server = http.createServer(async (req, res) => {
    const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
    try {
      if (req.method === 'GET' && req.url === '/health') return json(200, { ok: true, open: open() });
      if (!crypto.timingSafeEqual(hash(req.headers.authorization || ''), expected)) return json(401, { ok: false, code: 'nao_autorizado' });
      const [, root, id, action] = req.url.split('?')[0].split('/');
      if (root !== 'sessions' || !UUID.test(id || '')) return json(404, { ok: false, code: 'nao_encontrado' });
      if (req.method === 'GET' && !action) return json(200, sessions.has(id) ? get(id).status() : { state: 'desligado', paired: false });
      if (req.method !== 'POST') return json(405, { ok: false, code: 'metodo' });
      const body = await read(req);
      const s = get(id);
      if (action === 'connect') {
        await s.wiping;
        if (!s.wanted && open() >= maxSessions) return json(200, { ok: false, code: 'lotado', message: 'Limite de lojas conectadas atingido neste servidor' });
        if (s.state === 'caiu' || s.state === 'erro') { clearTimeout(s.retryTimer); await s.restart(); } else s.start();
        return json(200, { ok: true, ...s.status() });
      }
      if (action === 'disconnect') { await s.disconnect(); return json(200, { ok: true, ...s.status() }); }
      if (action === 'send') return json(200, { ok: true, ...await s.send(body) });
      return json(404, { ok: false, code: 'nao_encontrado' });
    } catch (e) {
      if (e instanceof SendError) return json(200, { ok: false, code: e.code, message: e.message, retry: e.retry });
      log(`erro: ${String(e.message).replace(/\d{6,}/g, '<num>')}`);
      return json(500, { ok: false, code: 'interno' });
    }
  });
  server.requestTimeout = 0; // o envio espera a vez na fila; o backend tem o próprio prazo
  const close = async () => { server.close(); await Promise.all([...sessions.values()].map((s) => s.stop())); };
  return { server, sessions, close };
}

module.exports = { createService };

if (require.main === module) {
  const service = createService({
    token: process.env.WHATSAPP_SERVICE_TOKEN,
    dir: process.env.WHATSAPP_DATA_DIR || path.join(__dirname, '..', 'data'),
    engine: [process.env.WHATSAPP_ENGINE || '/app/mercadoflow-whatsapp'],
    callback: process.env.WHATSAPP_CALLBACK_URL || 'http://mercadoflow-backend:8080/api/v1/public/whatsapp/session',
    maxSessions: Number(process.env.WHATSAPP_MAX_SESSIONS) || 15,
  });
  service.server.listen(Number(process.env.PORT) || 8090, () => console.log('WhatsApp por QR Code pronto'));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => service.close().finally(() => process.exit(0)));
}
