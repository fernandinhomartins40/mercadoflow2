import api from './api';
import type { SupplierOrder } from '../types/analytics.types';

/** WhatsApp da loja por QR Code. */
export interface StoreWhatsApp {
  available: boolean;
  state: 'indisponivel' | 'desligado' | 'iniciando' | 'qr' | 'lido' | 'conectado' | 'caiu' | 'erro';
  /** PNG em base64, só enquanto o QR Code está na tela. */
  qrPng: string | null;
  phone: string | null;
  name: string | null;
  connectedAt: string | null;
  reason: string | null;
  sentToday: number;
  dailyLimit: number;
  pausedUntil: string | null;
  newContactsPausedUntil: string | null;
  riskVersion: string;
}

export interface WhatsAppDelivery {
  id: string;
  status: 'PENDENTE' | 'ENVIANDO' | 'ENVIADA' | 'FALHOU' | 'INCERTA';
  phone: string;
  recipient: string | null;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
}

export const storeWhatsappService = {
  view: async (marketId: string): Promise<StoreWhatsApp> => (await api.get(`/v1/markets/${marketId}/whatsapp`)).data,
  connect: async (marketId: string, riskVersion: string): Promise<StoreWhatsApp> =>
    (await api.post(`/v1/markets/${marketId}/whatsapp/connect`, { riskVersion }, { timeout: 60000 })).data,
  disconnect: async (marketId: string): Promise<StoreWhatsApp> => (await api.post(`/v1/markets/${marketId}/whatsapp/disconnect`, {}, { timeout: 60000 })).data,
  orderDelivery: async (marketId: string, orderId: string): Promise<{ connected: boolean; delivery: WhatsAppDelivery | null }> =>
    (await api.get(`/v1/markets/${marketId}/supplier-orders/${orderId}/whatsapp`)).data,
  sendOrder: async (marketId: string, orderId: string, phone?: string): Promise<{ order: SupplierOrder; delivery: WhatsAppDelivery }> =>
    (await api.post(`/v1/markets/${marketId}/supplier-orders/${orderId}/whatsapp`, phone ? { phone } : {})).data,
};
