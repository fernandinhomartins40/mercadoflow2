// Uma loja = um número = um processo do motor. Aqui ficam o estado da conexão e as travas de envio.
// As travas são a última barreira: valem mesmo que quem chamou peça outra coisa.
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const DEFAULTS = {
  dailyLimit: 40, // mensagens por dia, por loja (respostas numa conversa contam à parte)
  dailyNew: 10, // pessoas novas por dia: falar com muita gente nova é o que mais bloqueia número
  dailyReplies: 40, // trava contra duas respostas automáticas conversando entre si
  gapMin: 6_000, gapMax: 15_000, // espera entre mensagens
  typingMin: 1_200, typingMax: 3_000,
  maxQueue: 20,
  qrTimeout: 3 * MIN,
  sendTimeout: 70_000, checkTimeout: 25_000,
  maxDown: 10 * MIN, // caído por mais que isso: reabre o motor
  oldMessage: 12 * HOUR, // resposta mais velha que isso não vale mais
  backoff: [5_000, 30_000, 2 * MIN, 10 * MIN],
};

/** Erro com código para o MercadoFlow decidir: retry = pode tentar de novo sem risco de mandar duas vezes. */
class SendError extends Error {
  constructor(code, message, retry = false) { super(message); this.code = code; this.retry = retry; }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms).unref?.());
const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const spDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(t));

class Session {
  constructor(id, { dir, engine, onEvent, options = {}, now = Date.now, log = () => {} }) {
    this.id = id;
    this.dir = path.join(dir, id);
    this.engine = engine; // [comando, ...args]
    this.onEvent = onEvent;
    this.opt = { ...DEFAULTS, ...options };
    this.now = now;
    this.log = (m) => log(`[${id.slice(0, 8)}] ${String(m).replace(/\d{6,}/g, '<num>')}`);
    this.state = 'desligado';
    this.qr = null;
    this.reason = null;
    this.proc = null;
    this.pending = new Map();
    this.running = new Map(); // envios em andamento, por chave
    this.seq = 0;
    this.fails = 0;
    this.queue = Promise.resolve();
    this.queued = 0;
    this.lastSent = 0;
    this.data = this.load();
  }

  // ---- Estado em disco -------------------------------------------------------
  get file() { return path.join(this.dir, 'estado.json'); }
  load() {
    const empty = { paired: false, me: null, name: null, day: null, sent: 0, fresh: 0, replies: 0, known: {}, listen: {}, keys: {}, ids: [], pausedUntil: 0, pausedNewUntil: 0 };
    try { return { ...empty, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch { return empty; }
  }
  save() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(`${this.file}.tmp`, this.file);
  }
  /** Zera as contas na virada do dia (horário de Brasília). */
  today() {
    const d = spDay(this.now());
    if (this.data.day !== d) {
      Object.assign(this.data, { day: d, sent: 0, fresh: 0, replies: 0 });
      const old = this.now() - 3 * DAY;
      for (const [k, v] of Object.entries(this.data.keys)) if (v.at < old) delete this.data.keys[k];
    }
    return this.data;
  }

  status() {
    const d = this.today();
    return {
      state: this.state, qr: this.state === 'qr' ? this.qr : null, me: d.me, name: d.name, paired: d.paired, reason: this.reason,
      sentToday: d.sent, dailyLimit: this.opt.dailyLimit,
      pausedUntil: d.pausedUntil > this.now() ? d.pausedUntil : null,
      pausedNewUntil: d.pausedNewUntil > this.now() ? d.pausedNewUntil : null,
    };
  }

  // ---- Ligar e desligar ------------------------------------------------------
  start() {
    if (this.proc) return;
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.wanted = true;
    this.state = 'iniciando';
    this.reason = null;
    this.qr = null;
    const [cmd, ...args] = this.engine;
    // O motor não recebe as chaves do serviço.
    const proc = spawn(cmd, [...args, path.join(this.dir, 'sessao.db')], {
      stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, MOTOR_LOG: process.env.MOTOR_LOG || '' },
    });
    this.proc = proc;
    let buf = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (c) => {
      buf += c;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (this.proc === proc) this.handle(m);
      }
    });
    proc.stderr.on('data', (c) => this.log(String(c).trim().slice(0, 500)));
    proc.stdin.on('error', () => {});
    let ended = false;
    const end = (why) => { if (!ended) { ended = true; this.exited(proc, why); } };
    proc.on('error', (e) => end(e.message));
    proc.on('exit', (code) => end(`código ${code}`));
    if (!this.data.paired) this.qrTimer = this.timer(() => this.stop('qr_expirou'), this.opt.qrTimeout);
  }

  timer(fn, ms) { const t = setTimeout(fn, ms); t.unref?.(); return t; }

  exited(proc, why) {
    if (this.proc !== proc) return;
    this.proc = null;
    clearTimeout(this.qrTimer);
    clearTimeout(this.downTimer);
    this.failPending();
    if (!this.wanted) return;
    if (!this.data.paired) {
      this.wanted = false;
      this.state = 'erro';
      this.reason = this.reason || 'nao_abriu';
      return this.log(`motor fechou antes de conectar (${why})`);
    }
    this.state = 'caiu';
    const wait = this.opt.backoff[Math.min(this.fails++, this.opt.backoff.length - 1)];
    this.log(`motor fechou (${why}); reabre em ${Math.round(wait / 1000)}s`);
    this.retryTimer = this.timer(() => { if (this.wanted && !this.proc) this.start(); }, wait);
  }

  /** Fecha o motor sem desconectar o aparelho. */
  stop(reason = null) {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    clearTimeout(this.qrTimer);
    clearTimeout(this.downTimer);
    const proc = this.proc;
    this.proc = null;
    this.state = 'desligado';
    this.reason = reason;
    this.qr = null;
    this.failPending();
    if (!proc) return Promise.resolve();
    return new Promise((done) => {
      const kill = setTimeout(() => proc.kill('SIGKILL'), 10_000);
      proc.once('exit', () => { clearTimeout(kill); done(); });
      if (proc.exitCode !== null || proc.signalCode) { clearTimeout(kill); return done(); }
      proc.stdin.end();
    });
  }

  restart() { return this.stop().then(() => this.start()); }

  /** Desconecta o aparelho no WhatsApp e apaga tudo que foi guardado da loja. */
  async disconnect() {
    this.leaving = true; // o "saiu" que chega agora é a resposta ao nosso pedido, não uma queda
    if (this.proc && this.state === 'conectado') await this.request({ op: 'logout' }, 15_000).catch(() => {});
    await this.wipe(null);
    this.leaving = false;
  }
  /** Quem for conectar de novo espera isto terminar (this.wiping), senão a limpeza apagaria a sessão nova. */
  wipe(reason) {
    this.wiping ||= this.erase(reason).finally(() => { this.wiping = null; });
    return this.wiping;
  }
  async erase(reason) {
    await this.stop(reason);
    fs.rmSync(this.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    this.data = this.load();
    this.fails = 0;
  }

  // ---- Conversa com o motor ----------------------------------------------------
  failPending() {
    for (const p of this.pending.values()) p.reject(new SendError('incerto', 'A conexão fechou no meio do envio'));
    this.pending.clear();
  }
  request(req, timeout) {
    if (!this.proc) return Promise.reject(new SendError('desconectado', 'WhatsApp desconectado', true));
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const t = this.timer(() => { this.pending.delete(id); reject(new SendError('incerto', 'O WhatsApp demorou para responder')); }, timeout);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(t); resolve(v); },
        reject: (e) => { clearTimeout(t); reject(e); },
      });
      this.proc.stdin.write(`${JSON.stringify({ id, ...req })}\n`);
    });
  }

  handle(m) {
    if (m.id && !m.ev) {
      const p = this.pending.get(m.id);
      this.pending.delete(m.id);
      if (!p) return;
      return m.err !== undefined ? p.reject(new Error(String(m.err))) : p.resolve(m.ok);
    }
    switch (m.ev) {
      case 'qr':
        this.state = 'qr'; this.qr = m.code; break;
      case 'qr_fim':
        this.stop('qr_expirou'); break;
      case 'lido':
        clearTimeout(this.qrTimer);
        this.state = 'lido'; this.qr = null; break;
      case 'pronto': {
        clearTimeout(this.qrTimer);
        clearTimeout(this.downTimer);
        const first = !this.data.paired || this.data.me !== m.me;
        this.state = 'conectado'; this.qr = null; this.reason = null; this.fails = 0;
        Object.assign(this.data, { paired: true, me: m.me || null, name: m.name || null });
        this.save();
        if (first) this.onEvent(this.id, { type: 'conectado', me: this.data.me, name: this.data.name });
        break;
      }
      case 'caiu':
        if (this.state === 'conectado') this.state = 'caiu';
        clearTimeout(this.downTimer);
        if (this.data.paired) this.downTimer = this.timer(() => this.restart(), this.opt.maxDown);
        break;
      case 'saiu': {
        if (this.leaving) break;
        // Desconectado pelo celular (Aparelhos conectados) ou pelo próprio WhatsApp: a sessão morreu.
        const was = this.data.paired;
        this.wipe('saiu_pelo_celular').catch((e) => this.log(e.message));
        if (was) this.onEvent(this.id, { type: 'desconectado', reason: 'saiu_pelo_celular' });
        break;
      }
      case 'ban':
        this.data.pausedUntil = this.now() + DAY;
        this.save();
        this.onEvent(this.id, { type: 'bloqueado', until: this.data.pausedUntil });
        break;
      case 'erro':
        this.reason = String(m.msg || 'erro').slice(0, 200);
        this.log(this.reason);
        break;
      case 'falha':
        this.log(`falha ao conectar: ${m.msg}`);
        break;
      case 'in':
        this.inbound(m); break;
      default:
    }
  }

  /** Só segue o texto de quem recebe avisos do MercadoFlow; o resto é descartado sem guardar nem registrar. */
  inbound(m) {
    const asked = this.data.listen[m.phone];
    if (!asked || !m.body || this.data.ids.includes(m.id)) return;
    if (m.ts && this.now() - m.ts * 1000 > this.opt.oldMessage) return;
    this.data.ids = [...this.data.ids, m.id].slice(-200);
    this.save();
    this.onEvent(this.id, { type: 'mensagem', phone: asked, body: String(m.body).slice(0, 500), messageId: m.id });
  }

  // ---- Enviar --------------------------------------------------------------------
  /** Mesma chave = mesmo envio: repetir o pedido devolve o resultado, nunca manda de novo. */
  send(req) {
    const { key, to, text } = req;
    if (!/^[\w:.-]{8,120}$/.test(key || '')) return Promise.reject(new SendError('pedido_invalido', 'Chave do envio inválida'));
    if (!/^55\d{10,11}$/.test(to || '')) return Promise.reject(new SendError('numero_invalido', 'Número de WhatsApp inválido: use DDD + número'));
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) return Promise.reject(new SendError('pedido_invalido', 'Texto vazio ou longo demais'));
    if (this.running.has(key)) return this.running.get(key);
    const old = this.data.keys[key];
    if (old) return old.wamid ? Promise.resolve({ wamid: old.wamid }) : Promise.reject(new SendError('incerto', 'Este envio foi interrompido e não deu para confirmar'));
    if (this.queued >= this.opt.maxQueue) return Promise.reject(new SendError('ocupado', 'Há muitas mensagens na fila desta loja', true));
    this.queued++;
    const job = this.queue.then(() => this.deliver(req)).finally(() => { this.queued--; this.running.delete(key); });
    this.queue = job.catch(() => {});
    this.running.set(key, job);
    return job;
  }

  guard({ to, reply }) {
    const d = this.today(), now = this.now();
    if (this.state !== 'conectado') throw new SendError('desconectado', 'O WhatsApp da loja está desconectado', true);
    if (d.pausedUntil > now) throw new SendError('pausado', 'O WhatsApp restringiu este número. Os envios voltam sozinhos em até 24 horas', true);
    if (reply) {
      if (d.replies >= this.opt.dailyReplies) throw new SendError('limite_dia', 'Limite de respostas do dia atingido');
      return;
    }
    if (d.sent >= this.opt.dailyLimit) throw new SendError('limite_dia', `Limite de ${this.opt.dailyLimit} mensagens por dia atingido`, true);
    if (!d.known[to]) {
      if (d.pausedNewUntil > now) throw new SendError('numero_restrito', 'O WhatsApp não está deixando este número começar conversas novas. Mande pelo celular ou peça para o contato escrever primeiro');
      if (d.fresh >= this.opt.dailyNew) throw new SendError('limite_novos', `Limite de ${this.opt.dailyNew} contatos novos por dia atingido`, true);
    }
  }

  async deliver(req) {
    const { key, to, text, listen, reply } = req;
    this.guard(req);
    if (!reply) {
      const wait = this.lastSent + between(this.opt.gapMin, this.opt.gapMax) - this.now();
      if (this.lastSent && wait > 0) { await sleep(wait); this.guard(req); }
    }
    const d = this.data;
    const fresh = !d.known[to];
    let phone = d.known[to]?.phone;
    if (!phone) {
      // Confere se o número existe e descobre como o WhatsApp o escreve (com ou sem o nono dígito).
      const r = await this.request({ op: 'check', phone: to }, this.opt.checkTimeout)
        .catch((e) => { throw new SendError('desconectado', `Não deu para conferir o número: ${e.message}`, true); });
      if (!r.exists) throw new SendError('sem_whatsapp', 'Este número não tem WhatsApp');
      phone = r.phone || to;
    }
    // Gravado antes de enviar: se tudo cair agora, o envio fica "incerto" e nunca é repetido sozinho.
    d.keys[key] = { at: this.now() };
    if (listen) d.listen[phone] = to;
    this.save();
    this.lastSent = this.now();
    try {
      const typing = Math.min(this.opt.typingMax, Math.max(this.opt.typingMin, text.length * 15));
      const r = await this.request({ op: 'send', to: phone, text, typing }, this.opt.sendTimeout);
      d.keys[key].wamid = r.id;
      d.ids = [...d.ids, r.id].slice(-200);
      d.known[to] = { phone, at: this.now() };
      if (reply) d.replies++; else { d.sent++; if (fresh) d.fresh++; }
      this.lastSent = this.now();
      this.save();
      return { wamid: r.id };
    } catch (e) {
      const msg = String(e.message || e);
      if (/^nack:/.test(msg)) {
        // O WhatsApp recusou: com certeza não chegou.
        delete d.keys[key];
        const code = msg.slice(5);
        if (code === '463') d.pausedNewUntil = this.now() + 3 * DAY;
        this.save();
        this.log(`envio recusado (${code})`);
        throw code === '463'
          ? new SendError('numero_restrito', 'O WhatsApp não está deixando este número começar conversas novas. Mande pelo celular ou peça para o contato escrever primeiro')
          : new SendError('recusado', 'O WhatsApp recusou esta mensagem');
      }
      // Sem confirmação conta como enviada: gasta o limite e não repete.
      if (reply) d.replies++; else { d.sent++; if (fresh) d.fresh++; }
      this.save();
      this.log(`envio sem confirmação: ${msg}`);
      throw new SendError('incerto', 'Não deu para confirmar o envio. Confira na conversa antes de mandar de novo');
    }
  }
}

const sign = (secret, ts, body) => crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');

module.exports = { Session, SendError, sign };
