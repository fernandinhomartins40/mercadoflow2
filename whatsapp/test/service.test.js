const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createService } = require('../src/server');
const { sign } = require('../src/session');

const TOKEN = 'x'.repeat(40);
const ENGINE = [process.execPath, path.join(__dirname, 'motor-falso.js')];
const until = async (fn, what) => { for (let i = 0; i < 300; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 20)); } throw new Error(`não aconteceu: ${what}`); };

async function setup(t, options = {}, extra = {}) {
  const dir = extra.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'mfwa-'));
  const events = [];
  const hook = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; }).on('end', () => {
      assert.equal(req.headers['x-mf-signature'], sign(TOKEN, req.headers['x-mf-timestamp'], b));
      events.push(JSON.parse(b)); res.end();
    });
  });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const service = createService({
    token: TOKEN, dir, engine: ENGINE, callback: `http://127.0.0.1:${hook.address().port}/`, log: () => {}, ...extra.service,
    options: { gapMin: 0, gapMax: 0, typingMin: 0, typingMax: 0, backoff: [20], ...options },
  });
  await new Promise((r) => service.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${service.server.address().port}`;
  const id = extra.id || crypto.randomUUID();
  const call = async (action = '', body, headers = { authorization: `Bearer ${TOKEN}` }) => {
    const r = await fetch(`${base}/sessions/${id}${action}`, body === undefined ? { headers } : { method: 'POST', body: JSON.stringify(body), headers });
    return { http: r.status, ...await r.json() };
  };
  const db = path.join(dir, id, 'sessao.db');
  const cmd = (c) => fs.writeFileSync(`${db}.cmd`, typeof c === 'string' ? c : JSON.stringify(c));
  const wire = () => (fs.existsSync(`${db}.log`) ? fs.readFileSync(`${db}.log`, 'utf8').trim().split('\n').map(JSON.parse) : []);
  const state = (s) => until(async () => (await call()).state === s, s);
  const connect = async () => { await call('/connect', {}); await state('qr'); cmd('parear'); await state('conectado'); };
  let n = 0;
  const send = (to, text = 'oi', more = {}) => call('/send', { key: `teste-chave-${++n}`, to, text, ...more });
  let closed = false;
  const close = async () => { if (closed) return; closed = true; await service.close(); hook.close(); };
  t.after(async () => { await close(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  return { service, dir, id, events, call, cmd, wire, state, connect, send, close, base };
}

const A = '5511987650001', B = '5511987650002', C = '5511987650003';

test('sem a chave do serviço nada responde, e o id não vira caminho de arquivo', async (t) => {
  const s = await setup(t);
  assert.equal((await s.call('', undefined, {})).http, 401);
  assert.equal((await s.call('/send', {}, { authorization: 'Bearer errado' })).http, 401);
  const r = await fetch(`${s.base}/sessions/..%2f..%2fetc`, { headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(r.status, 404);
  assert.throws(() => createService({ token: 'curto', dir: s.dir, engine: ENGINE }));
});

test('conecta pelo QR Code, avisa o MercadoFlow e reabre sozinho depois de reiniciar', async (t) => {
  const s = await setup(t);
  assert.equal((await s.call()).state, 'desligado');
  await s.call('/connect', {});
  await s.state('qr');
  assert.equal((await s.call()).qr, '2@codigo');
  s.cmd('parear');
  await s.state('conectado');
  assert.equal((await s.call()).qr, null);
  await until(() => s.events.length === 1, 'aviso de conectado');
  assert.deepEqual(s.events[0], { market: s.id, type: 'conectado', me: '5511900000001', name: 'Loja' });
  await s.service.close();
  const again = createService({ token: TOKEN, dir: s.dir, engine: ENGINE, callback: 'http://127.0.0.1:1/', log: () => {} });
  await until(() => again.sessions.get(s.id).state === 'conectado', 'reabrir sem novo QR');
  await again.close();
});

test('QR Code sem leitura expira', async (t) => {
  const s = await setup(t, { qrTimeout: 200 });
  await s.call('/connect', {});
  await until(async () => (await s.call()).reason === 'qr_expirou', 'expirar');
  assert.equal((await s.call()).state, 'desligado');
});

test('envia para o número que o WhatsApp confirma e nunca repete a mesma chave', async (t) => {
  const s = await setup(t);
  await s.connect();
  const [a, b] = await Promise.all([1, 2].map(() => s.call('/send', { key: 'pedido:1234', to: A, text: 'Pedido' })));
  assert.equal(a.ok, true);
  assert.equal(a.wamid, b.wamid);
  assert.equal((await s.call('/send', { key: 'pedido:1234', to: A, text: 'Pedido' })).wamid, a.wamid);
  assert.equal(s.wire().length, 1);
  assert.equal(s.wire()[0].to, '551187650001');
});

test('desconectado, número errado e número sem WhatsApp dão erros diferentes', async (t) => {
  const s = await setup(t);
  assert.deepEqual([(await s.send(A)).code, (await s.send(A)).retry], ['desconectado', true]);
  await s.connect();
  assert.equal((await s.send('123')).code, 'numero_invalido');
  assert.equal((await s.send('120363000000000000@g.us')).code, 'numero_invalido');
  const r = await s.send('5511987650000');
  assert.deepEqual([r.code, r.retry], ['sem_whatsapp', false]);
  assert.equal(s.wire().length, 0);
});

test('limites do dia: total, contatos novos e respostas contam separado', async (t) => {
  const s = await setup(t, { dailyLimit: 3, dailyNew: 2, dailyReplies: 1 });
  await s.connect();
  assert.equal((await s.send(A)).ok, true);
  assert.equal((await s.send(B)).ok, true);
  assert.equal((await s.send(C)).code, 'limite_novos');
  assert.equal((await s.send(A)).ok, true);
  assert.equal((await s.send(A)).code, 'limite_dia');
  assert.equal((await s.send(A, 'ok', { reply: true })).ok, true);
  assert.equal((await s.send(A, 'ok', { reply: true })).code, 'limite_dia');
});

test('número restrito pelo WhatsApp: para contatos novos, segue com quem já conversa', async (t) => {
  const s = await setup(t);
  await s.connect();
  assert.equal((await s.send(A)).ok, true);
  assert.equal((await s.send('5511987650463')).code, 'numero_restrito');
  assert.equal((await s.send(B)).code, 'numero_restrito');
  assert.equal((await s.send(A)).ok, true);
});

test('sem confirmação fica incerto e a mesma chave não manda de novo', async (t) => {
  const s = await setup(t);
  await s.connect();
  const req = { key: 'pedido:9999', to: '5511987650999', text: 'oi' };
  assert.deepEqual([(await s.call('/send', req)).code, (await s.call('/send', req)).code], ['incerto', 'incerto']);
  assert.equal(s.wire().length, 1);
});

test('motor que cai no meio do envio: incerto, e reabre sozinho', async (t) => {
  const s = await setup(t);
  await s.connect();
  assert.equal((await s.send('5511987650666')).code, 'incerto');
  await s.state('conectado');
  assert.equal((await s.send(A)).ok, true);
});

test('bloqueio temporário pausa todos os envios e avisa', async (t) => {
  const s = await setup(t);
  await s.connect();
  s.cmd({ ev: 'ban' });
  await until(() => s.events.some((e) => e.type === 'bloqueado'), 'aviso de bloqueio');
  assert.equal((await s.send(A)).code, 'pausado');
});

test('só passa adiante a resposta de quem recebe avisos', async (t) => {
  const s = await setup(t);
  await s.connect();
  await s.send(A, 'aviso', { listen: true });
  await s.send(B, 'pedido');
  const say = async (phone, body, id, ts = Date.now() / 1000) => { s.cmd({ ev: 'in', phone, body, id, ts }); await new Promise((r) => setTimeout(r, 80)); };
  await say('551187650002', 'conversa do fornecedor', 'I1');
  await say('551199999999', 'conversa de cliente', 'I2');
  await say('551187650001', 'antiga', 'I3', Date.now() / 1000 - 86_400);
  await say('551187650001', 'sim', 'I4');
  await say('551187650001', 'sim', 'I4');
  await until(() => s.events.some((e) => e.type === 'mensagem'), 'resposta');
  assert.deepEqual(s.events.filter((e) => e.type === 'mensagem'), [{ market: s.id, type: 'mensagem', phone: A, body: 'sim', messageId: 'I4' }]);
  assert.ok(!fs.readFileSync(path.join(s.dir, s.id, 'estado.json'), 'utf8').includes('conversa'));
});

test('desconectar (pelo painel ou pelo celular) apaga os dados da loja', async (t) => {
  const s = await setup(t);
  await s.connect();
  await s.call('/disconnect', {});
  assert.equal(fs.existsSync(path.join(s.dir, s.id)), false);
  assert.equal(s.events.some((e) => e.type === 'desconectado'), false, 'quem pediu foi o painel: não precisa avisar');
  await s.connect();
  s.cmd({ ev: 'saiu' });
  await until(() => s.events.some((e) => e.type === 'desconectado'), 'aviso');
  await until(() => !fs.existsSync(path.join(s.dir, s.id)), 'apagar');
  assert.equal((await s.call()).reason, 'saiu_pelo_celular');
});

test('limite de lojas por servidor', async (t) => {
  const s = await setup(t, {}, { service: { maxSessions: 0 } });
  assert.equal((await s.call('/connect', {})).code, 'lotado');
});
