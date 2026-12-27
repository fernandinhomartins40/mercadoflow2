// Motor do WhatsApp, sem navegador: um processo por loja conectada.
// Conversa com o serviço (../src) por linhas JSON: pedidos na entrada ({"id":1,"op":"check","phone":"55..."}),
// respostas ({"id":1,"ok":...} ou {"id":1,"err":"..."}) e eventos ({"ev":"qr",...}) na saída.
// Uso: mercadoflow-whatsapp <arquivo da sessão .db>. Fecha quando a entrada fecha.
//
// Privacidade: grupos, histórico, agenda, fotos e arquivos são ignorados aqui mesmo. Só saem textos de conversas
// individuais, e o serviço descarta os de quem não recebe avisos do MercadoFlow.
use std::collections::HashMap;
use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::watch;
use whatsapp_rust::prelude::*;
use whatsapp_rust::types::message::MessageInfo;
use whatsapp_rust::wacore::store::DevicePropsOverride;
use whatsapp_rust_tokio_transport::{BoxedStream, StreamDialer, TokioTransportError, TokioWebSocketTransportFactory};

type Res<T> = Result<T, String>;

// Avisos da biblioteca na saída de erros, sem números longos (telefones). Só liga com MOTOR_LOG (ex.: debug).
struct Log;
impl log::Log for Log {
    fn enabled(&self, _: &log::Metadata) -> bool {
        true
    }
    fn log(&self, r: &log::Record) {
        let text = format!("[motor] {} {}: {}", r.level(), r.target(), r.args());
        let safe: Vec<String> = text
            .split_inclusive(|c: char| !c.is_ascii_digit())
            .map(|p| if p.chars().filter(char::is_ascii_digit).count() >= 6 { "<num> ".into() } else { p.to_owned() })
            .collect();
        eprintln!("{}", safe.concat());
    }
    fn flush(&self) {}
}

// Tenta todos os endereços do WhatsApp (o padrão da biblioteca só tenta o primeiro), com prazo curto em cada um.
struct Dialer;
#[async_trait::async_trait]
impl StreamDialer for Dialer {
    async fn dial(&self, host: &str, port: u16) -> Result<BoxedStream, TokioTransportError> {
        let mut last = std::io::Error::other("sem endereço");
        let mut addrs: Vec<_> = tokio::net::lookup_host((host, port)).await?.collect();
        addrs.sort_by_key(|a| a.is_ipv6());
        for a in addrs {
            match tokio::time::timeout(Duration::from_secs(6), tokio::net::TcpStream::connect(a)).await {
                Ok(Ok(s)) => return Ok(Box::new(s)),
                Ok(Err(e)) => last = e,
                Err(_) => last = std::io::ErrorKind::TimedOut.into(),
            }
        }
        Err(last.into())
    }
}

fn out(v: Value) {
    let mut o = std::io::stdout().lock();
    let _ = writeln!(o, "{v}");
    let _ = o.flush();
}
fn text_err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// Confirmações do servidor por id da mensagem. Podem chegar antes de o envio devolver o id.
struct Acks {
    seen: Mutex<HashMap<String, Option<String>>>,
    bump: watch::Sender<u64>,
}
impl Acks {
    fn add(&self, id: &str, error: Option<String>) {
        let mut seen = self.seen.lock().unwrap();
        if seen.len() > 1000 {
            seen.clear();
        }
        seen.insert(id.to_owned(), error);
        drop(seen);
        self.bump.send_modify(|n| *n += 1);
    }
    async fn wait(&self, id: &str) -> Res<()> {
        let mut rx = self.bump.subscribe();
        let wait = async {
            loop {
                if let Some(error) = self.seen.lock().unwrap().remove(id) {
                    return error;
                }
                if rx.changed().await.is_err() {
                    return Some("fechando".into());
                }
            }
        };
        match tokio::time::timeout(Duration::from_secs(45), wait).await {
            Err(_) => Err("sem_confirmacao".into()),
            Ok(Some(code)) => Err(format!("nack:{code}")),
            Ok(None) => Ok(()),
        }
    }
}

// Só o número, sem o aparelho ("55119...:12" -> "55119...").
fn user(j: &Jid) -> String {
    j.user.split([':', '.']).next().unwrap_or("").to_owned()
}

// Telefone de um endereço (já é telefone, ou é um LID com telefone conhecido).
async fn phone_of(client: &Client, jid: &Jid) -> Option<String> {
    if jid.is_pn() {
        return Some(user(jid));
    }
    if !jid.is_lid() {
        return None;
    }
    let entry = client.get_lid_pn_entry(&Jid::lid(user(jid))).await.ok().flatten()?;
    Some(entry.phone_number.to_string())
}

// Texto de uma conversa individual. "self": o dono escreveu na conversa consigo mesmo (número da loja = número do dono).
async fn on_message(client: &Client, info: &MessageInfo, message: &wa::Message) {
    let src = &info.source;
    if !(src.chat.is_pn() || src.chat.is_lid()) {
        return; // grupos, status e canais ficam de fora
    }
    let Some(text) = message.get_base_message().text_content() else { return };
    let (jid, alt) = if src.is_from_me { (&src.chat, &src.recipient_alt) } else { (&src.sender, &src.sender_alt) };
    let me = client.pn().map(|j| user(&j));
    let own_chat = src.is_from_me && (client.lid().is_some_and(|l| user(&l) == user(jid)) || me.as_deref() == Some(user(jid).as_str()));
    if src.is_from_me && !own_chat {
        return; // o que o dono escreve para outras pessoas não interessa
    }
    let phone = if own_chat {
        me
    } else {
        match alt.as_ref().filter(|a| a.is_pn()) {
            Some(a) if !jid.is_pn() => Some(user(a)),
            _ => phone_of(client, jid).await,
        }
    };
    let Some(phone) = phone else { return };
    let body: String = text.chars().take(500).collect();
    out(json!({"ev": "in", "phone": phone, "self": own_chat, "body": body, "id": info.id.to_string(), "ts": info.timestamp.as_secs()}));
}

async fn on_event(event: &Event, client: &Client, acks: &Acks) {
    match event {
        Event::PairingQrCode(qr) => out(json!({"ev": "qr", "code": qr.code})),
        Event::PairingQrCodesExhausted(_) => out(json!({"ev": "qr_fim"})),
        Event::PairSuccess(_) => out(json!({"ev": "lido"})),
        Event::Connected(_) => out(json!({"ev": "pronto", "me": client.pn().map(|j| user(&j)), "name": client.push_name()})),
        Event::Disconnected(_) => out(json!({"ev": "caiu"})),
        Event::ConnectFailure(f) => out(json!({"ev": "falha", "msg": format!("{:?}", f.reason)})),
        Event::LoggedOut(_) => out(json!({"ev": "saiu"})),
        Event::StreamReplaced(_) => out(json!({"ev": "erro", "msg": "Esta conexão foi aberta em outro lugar"})),
        Event::ClientOutdated(_) => out(json!({"ev": "erro", "msg": "O WhatsApp pede uma versão mais nova do MercadoFlow"})),
        Event::TemporaryBan(_) => out(json!({"ev": "ban"})),
        Event::ServerAck(a) if a.class.as_deref() == Some("message") => acks.add(&a.id, a.error.clone()),
        Event::Messages(batch) => {
            for m in batch.messages.iter() {
                on_message(client, &m.info, &m.message).await;
            }
        }
        _ => {}
    }
}

async fn run(client: &Arc<Client>, acks: &Acks, req: &Value) -> Res<Value> {
    let get = |k: &str| req[k].as_str().unwrap_or("").to_owned();
    match get("op").as_str() {
        "check" => {
            let found = client.contacts().is_on_whatsapp(&[Jid::pn(get("phone"))]).await.map_err(text_err)?;
            let Some(r) = found.into_iter().next().filter(|r| r.is_registered) else {
                return Ok(json!({"exists": false}));
            };
            let pn = if r.jid.is_pn() { Some(user(&r.jid)) } else { r.pn_jid.as_ref().map(user) };
            Ok(json!({"exists": true, "phone": pn}))
        }
        "send" => {
            let jid = Jid::pn(get("to"));
            // "Digitando..." por alguns segundos antes, como uma pessoa.
            if let Some(ms) = req["typing"].as_u64().filter(|&ms| ms > 0) {
                let cs = client.chatstate();
                let _ = cs.send_composing(&jid).await;
                tokio::time::sleep(Duration::from_millis(ms.min(8000))).await;
                let _ = cs.send_paused(&jid).await;
            }
            let sent = client.send_message(jid, wa::Message::text(get("text"))).await.map_err(text_err)?;
            let id = sent.message_id.to_string();
            acks.wait(&id).await?;
            Ok(json!({"id": id}))
        }
        "logout" => {
            let _ = client.logout().await;
            Ok(json!({}))
        }
        op => Err(format!("pedido desconhecido: {op}")),
    }
}

#[tokio::main(worker_threads = 2)]
async fn main() {
    let _ = log::set_logger(&Log);
    log::set_max_level(std::env::var("MOTOR_LOG").ok().and_then(|l| l.parse().ok()).unwrap_or(log::LevelFilter::Off));
    let db = std::env::args().nth(1).expect("uso: mercadoflow-whatsapp <sessao.db>");
    if let Err(e) = start(&db).await {
        out(json!({"ev": "erro", "msg": e}));
        std::process::exit(1);
    }
    // Pedidos e eventos em andamento não seguram o fechamento.
    std::process::exit(0);
}

// Versão atual do WhatsApp Web, lida de connect.facebook.net (é a fonte que a biblioteca usa no navegador).
// A fonte padrão (web.whatsapp.com/sw.js) responde 429 para servidores e, sem ela, o QR Code nunca vem.
async fn web_version() -> Option<(u32, u32, u32)> {
    use whatsapp_rust::http::{HttpClient, HttpRequest, UreqHttpClient};
    let req = HttpRequest::get("https://connect.facebook.net/en_US/sdk.js");
    let res = tokio::time::timeout(Duration::from_secs(15), UreqHttpClient::new().execute(req)).await.ok()?.ok()?;
    whatsapp_rust::version::parse_meta_sdk_js(std::str::from_utf8(&res.body).ok()?)
}

async fn start(db: &str) -> Res<()> {
    let acks = Arc::new(Acks { seen: Mutex::default(), bump: watch::channel(0).0 });
    let on_acks = acks.clone();
    let store = SqliteStore::open(db).await.map_err(text_err)?;
    let mut bot = Bot::builder()
        .with_backend(store)
        .with_transport_factory(TokioWebSocketTransportFactory::new().with_dialer(Dialer))
        .with_device_props(
            DevicePropsOverride::new()
                .with_os("MercadoFlow".to_owned())
                .with_platform_type(wa::device_props::PlatformType::DESKTOP),
        )
        .on_event(move |event, client| {
            let acks = on_acks.clone();
            async move { on_event(&event, &client, &acks).await }
        });
    if let Some(v) = web_version().await {
        bot = bot.with_version(v);
    }
    let bot = bot.build().await.map_err(text_err)?;
    let mut handle = bot.spawn();
    let client = handle.client();
    let mut lines = BufReader::new(tokio::io::stdin()).lines();
    loop {
        tokio::select! {
            _ = &mut handle => return Ok(()),
            line = lines.next_line() => {
                let Ok(Some(line)) = line else { break };
                let Ok(req) = serde_json::from_str::<Value>(&line) else { continue };
                let (client, acks) = (client.clone(), acks.clone());
                tokio::spawn(async move {
                    out(match run(&client, &acks, &req).await {
                        Ok(ok) => json!({"id": req["id"], "ok": ok}),
                        Err(err) => json!({"id": req["id"], "err": err}),
                    });
                });
            }
        }
    }
    let _ = tokio::time::timeout(Duration::from_secs(8), handle.shutdown()).await;
    Ok(())
}
