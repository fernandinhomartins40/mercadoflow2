import React, { useCallback, useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Card, Chip, PanelTitle } from '../flow/Flow';
import { storeWhatsappService, type StoreWhatsApp } from '../../services/storeWhatsapp.service';
import { apiError } from '../../screens/copilot/shared';

/** Versão do aviso de risco abaixo. Mudou o texto? Suba aqui e em StoreWhatsAppService.RISK_VERSION. */
const RISK_VERSION = '2026-12-27';

const REASON: Record<string, string> = {
  qr_expirou: 'O QR Code venceu sem leitura. Gere outro quando estiver com o celular na mão.',
  saiu_pelo_celular: 'O WhatsApp foi desconectado pelo celular. Conecte de novo para os pedidos voltarem a sair.',
  nao_abriu: 'Não foi possível abrir a conexão agora. Tente de novo em um minuto.',
};

const showPhone = (p?: string | null) => {
  const d = (p || '').replace(/^55/, '');
  return d.length >= 10 ? `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}` : p || '';
};
const at = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Conecta o WhatsApp da loja lendo um QR Code, como no WhatsApp Web. Só o dono vê. */
const StoreWhatsAppCard: React.FC<{ marketId: string }> = ({ marketId }) => {
  const [wa, setWa] = useState<StoreWhatsApp | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => storeWhatsappService.view(marketId).then(setWa), [marketId]);
  useEffect(() => { load().catch((e) => setError(apiError(e, 'Não foi possível ver a situação do WhatsApp.'))); }, [load]);

  // O QR Code muda a cada poucos segundos: consulta sempre só enquanto a conexão está em andamento.
  const connecting = wa?.state === 'iniciando' || wa?.state === 'qr' || wa?.state === 'lido';
  useEffect(() => {
    if (!connecting) return undefined;
    const t = window.setInterval(() => { load().catch(() => { /* a próxima consulta tenta de novo */ }); }, 2500);
    return () => window.clearInterval(t);
  }, [connecting, load]);

  const run = async (action: () => Promise<StoreWhatsApp>, fallback: string) => {
    setBusy(true); setError(null);
    try { setWa(await action()); setConfirmOff(false); } catch (e) { setError(apiError(e, fallback)); } finally { setBusy(false); }
  };
  const connect = () => run(() => storeWhatsappService.connect(marketId, RISK_VERSION), 'Não foi possível conectar.');
  const disconnect = () => run(() => storeWhatsappService.disconnect(marketId), 'Não foi possível desconectar.');

  const chip = wa?.state === 'conectado' ? <Chip tone="green">Conectado</Chip>
    : wa?.state === 'caiu' ? <Chip tone="amber">Reconectando</Chip>
      : connecting ? <Chip tone="amber">Conectando</Chip>
        : wa?.available ? <Chip tone="gray">Desconectado</Chip> : null;

  return (
    <Card as="section" aria-labelledby="wa-loja">
      <PanelTitle icon={Smartphone} title={<span id="wa-loja">WhatsApp da loja</span>}
        sub="Conecte o número da loja e os pedidos saem direto para o fornecedor, depois do seu sim." />
      <div className="fx-stack" style={{ marginTop: 12 }}>
        {chip && <div aria-live="polite">{chip}</div>}

        {wa && !wa.available && <p className="fx-muted" style={{ margin: 0 }}>A conexão por QR Code está indisponível agora. Os pedidos continuam abrindo no seu WhatsApp, prontos para enviar.</p>}

        {(wa?.state === 'conectado' || wa?.state === 'caiu') && (
          <>
            <p style={{ margin: 0 }}><b className="fx-num">{showPhone(wa.phone)}</b>{wa.name ? `, ${wa.name}` : ''}{wa.connectedAt ? <span className="fx-muted">. Conectado em {at(wa.connectedAt)}.</span> : null}</p>
            {wa.state === 'caiu' && <p className="fx-muted" style={{ margin: 0 }}>A conexão caiu e está voltando sozinha. Deixe o celular da loja ligado e com internet.</p>}
            <p className="fx-muted" style={{ margin: 0, fontSize: 14 }}>{wa.sentToday} de {wa.dailyLimit} mensagens hoje. O limite protege o número da loja.</p>
            {wa.pausedUntil && <p role="alert" style={{ margin: 0, color: 'var(--fx-red)' }}>O WhatsApp restringiu este número. Os envios voltam em {at(wa.pausedUntil)}.</p>}
            {!wa.pausedUntil && wa.newContactsPausedUntil && <p role="alert" style={{ margin: 0, color: 'var(--fx-amber)' }}>Até {at(wa.newContactsPausedUntil)}, só saem mensagens para quem já conversou com a loja por aqui.</p>}
            {confirmOff ? (
              <div className="fx-actions">
                <span>Desconectar? Os pedidos deixam de sair sozinhos.</span>
                <button type="button" className="fx-btn dark small" disabled={busy} onClick={disconnect}>{busy ? 'Desconectando…' : 'Desconectar'}</button>
                <button type="button" className="fx-btn ghost small" disabled={busy} onClick={() => setConfirmOff(false)}>Manter conectado</button>
              </div>
            ) : (
              <div className="fx-actions"><button type="button" className="fx-btn ghost small" onClick={() => setConfirmOff(true)}>Desconectar</button></div>
            )}
          </>
        )}

        {connecting && (
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ width: 232, height: 232, borderRadius: 14, background: '#fff', border: '1px solid var(--fx-line, #dfe5da)', display: 'grid', placeItems: 'center', padding: 8, textAlign: 'center' }}>
              {wa?.state === 'qr' && wa.qrPng
                ? <img src={`data:image/png;base64,${wa.qrPng}`} width={214} height={214} alt="QR Code para conectar o WhatsApp da loja" />
                : <span style={{ color: '#3c4a3f', fontSize: 14 }}>{wa?.state === 'lido' ? 'Código lido. Terminando de conectar…' : 'Preparando o QR Code…'}</span>}
            </div>
            <div style={{ flex: '1 1 240px' }}>
              <ol style={{ margin: 0, paddingLeft: 20, listStyle: 'decimal', lineHeight: 1.7 }}>
                <li>No celular da loja, abra o WhatsApp.</li>
                <li>Toque em Configurações e depois em Aparelhos conectados.</li>
                <li>Toque em Conectar um aparelho e aponte para este código.</li>
              </ol>
              <p className="fx-muted" style={{ margin: '8px 0 12px', fontSize: 14 }}>Está no próprio celular da loja? Abra esta tela no computador para poder ler o código.</p>
              <button type="button" className="fx-btn ghost small" disabled={busy} onClick={disconnect}>Cancelar</button>
            </div>
          </div>
        )}

        {wa?.available && (wa.state === 'desligado' || wa.state === 'erro') && (
          <>
            {wa.reason && <p role="status" style={{ margin: 0 }}>{REASON[wa.reason] || (wa.state === 'erro' ? wa.reason : null)}</p>}
            <div className="fx-muted" style={{ fontSize: 14 }}>
              <p style={{ margin: 0 }}>Antes de conectar:</p>
              <ul style={{ margin: '4px 0 0', paddingLeft: 20, listStyle: 'disc', lineHeight: 1.6 }}>
                <li>A conexão funciona como o WhatsApp Web, mas não é um serviço oficial do WhatsApp. O WhatsApp pode restringir ou bloquear um número conectado assim.</li>
                <li>Para diminuir esse risco, o MercadoFlow manda poucas mensagens, uma por vez, e nunca faz propaganda em massa.</li>
                <li>Pelo número da loja saem os pedidos e recados ao fornecedor que você aprovar e, se você ligar abaixo, os avisos para o seu celular.</li>
                <li>Não guardamos as suas conversas nem os seus contatos. Só lemos as respostas do número que recebe os avisos.</li>
              </ul>
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <input type="checkbox" className="fx-check" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>Entendi o risco e quero conectar o WhatsApp da loja.</span>
            </label>
            <div className="fx-actions"><button type="button" className="fx-btn primary small" disabled={!agree || busy} onClick={connect}>{busy ? 'Abrindo…' : 'Conectar WhatsApp'}</button></div>
          </>
        )}
        {error && <p role="alert" style={{ margin: 0, color: 'var(--fx-red)' }}>{error}</p>}
      </div>
    </Card>
  );
};

export default StoreWhatsAppCard;
