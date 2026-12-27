// Motor de mentira para os testes: fala o mesmo idioma do motor real, sem WhatsApp nenhum.
// O telefone decide o que acontece: final 0000 = sem WhatsApp, 0463 = restrito, 0999 = sem confirmação, 0666 = o motor cai.
const fs = require('node:fs');
const db = process.argv[2];
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const ready = () => { fs.writeFileSync(db, 'x'); out({ ev: 'pronto', me: '5511900000001', name: 'Loja' }); };
if (fs.existsSync(db)) ready(); else out({ ev: 'qr', code: '2@codigo' });
require('node:readline').createInterface({ input: process.stdin }).on('line', (l) => {
  const r = JSON.parse(l);
  if (r.op === 'check') return out({ id: r.id, ok: { exists: !r.phone.endsWith('0000'), phone: r.phone.replace(/^(55\d\d)9/, '$1') } });
  if (r.op === 'logout') { out({ id: r.id, ok: {} }); return out({ ev: 'saiu' }); }
  fs.appendFileSync(`${db}.log`, `${JSON.stringify(r)}\n`);
  if (r.to.endsWith('0463')) return out({ id: r.id, err: 'nack:463' });
  if (r.to.endsWith('0999')) return out({ id: r.id, err: 'sem_confirmacao' });
  if (r.to.endsWith('0666')) return process.exit(3);
  // Comandos dos testes, escritos no texto.
  if (r.text === '!parear') return ready();
  if (r.text.startsWith('!ev ')) out(JSON.parse(r.text.slice(4)));
  out({ id: r.id, ok: { id: `MSG${r.id}` } });
}).on('close', () => process.exit(0));
setInterval(() => { const f = `${db}.cmd`; if (fs.existsSync(f)) { const c = fs.readFileSync(f, 'utf8'); fs.rmSync(f); if (c === 'parear') { out({ ev: 'lido' }); ready(); } else out(JSON.parse(c)); } }, 20);
