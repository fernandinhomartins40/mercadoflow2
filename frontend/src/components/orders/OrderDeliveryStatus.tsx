import React, { useEffect, useState } from 'react';
import { storeWhatsappService, type WhatsAppDelivery } from '../../services/storeWhatsapp.service';

const OPEN = new Set(['PENDENTE', 'ENVIANDO']);

/** Como ficou o envio do pedido pelo WhatsApp da loja. Não aparece quando o pedido saiu por outro meio. */
const OrderDeliveryStatus: React.FC<{ marketId: string; orderId: string; onDark?: boolean; refresh?: unknown }> = ({ marketId, orderId, onDark, refresh }) => {
  const [d, setD] = useState<WhatsAppDelivery | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: number | undefined;
    const started = Date.now();
    const load = () => storeWhatsappService.orderDelivery(marketId, orderId).then((r) => {
      if (stop) return;
      setD(r.delivery);
      // Um envio leva de segundos a cerca de um minuto; depois disso, consulta com calma.
      if (r.delivery && OPEN.has(r.delivery.status)) timer = window.setTimeout(load, Date.now() - started < 120000 ? 3000 : 30000);
    }).catch(() => { /* a situação é um complemento: sem ela o pedido segue normal */ });
    setD(null);
    load();
    return () => { stop = true; window.clearTimeout(timer); };
  }, [marketId, orderId, refresh]);
  if (!d) return null;
  const to = d.recipient || 'o fornecedor';
  const text = d.status === 'ENVIADA' ? `Enviado para ${to} pelo WhatsApp da loja${d.sentAt ? ` às ${new Date(d.sentAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}.`
    : d.status === 'FALHOU' ? `O pedido não chegou a ${to}. ${d.error || ''} Envie de novo ou escolha outro meio.`
      : d.status === 'INCERTA' ? `Não deu para confirmar se o pedido chegou a ${to}. Confira na conversa antes de enviar de novo.`
        : d.error ? `Ainda não saiu: ${d.error}. Vamos tentar de novo por até 4 horas.` : `Enviando para ${to}…`;
  const bad = d.status === 'FALHOU' || d.status === 'INCERTA';
  return <p role="status" style={{ margin: '8px 0 0', fontSize: 14, fontWeight: 600, color: onDark ? (bad ? '#ffd2c9' : '#dff5c8') : bad ? '#b3261e' : 'var(--brand-700)' }}>{text}</p>;
};

export default OrderDeliveryStatus;
