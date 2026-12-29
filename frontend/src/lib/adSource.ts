import { IS_GESTAO_APP } from './nativeApp';

/**
 * Anúncio que trouxe a pessoa ao site: o link do anúncio traz fbclid (Meta) e
 * utm_campaign. Fica só neste navegador, por 28 dias, e vai junto com o
 * formulário de cadastro. Sem cookie e sem script da Meta no site.
 */
const KEY = 'mf-origem';
const TTL_MS = 28 * 86_400_000;

export interface AdSource { fbc?: string; campaign?: string }

export function readAdSource(now = Date.now()): AdSource {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (AdSource & { at?: number }) | null;
    if (!o?.at || now - o.at > TTL_MS) return {};
    return { ...(o.fbc && { fbc: o.fbc }), ...(o.campaign && { campaign: o.campaign }) };
  } catch {
    return {};
  }
}

export function saveAdSource(search: string, now = Date.now()) {
  if (IS_GESTAO_APP) return;
  const q = new URLSearchParams(search);
  const fbclid = q.get('fbclid');
  const campaign = q.get('utm_campaign');
  if (!fbclid && !campaign) return;
  const old = readAdSource(now);
  try {
    localStorage.setItem(KEY, JSON.stringify({
      fbc: fbclid ? `fb.1.${now}.${fbclid}`.slice(0, 300) : old.fbc,
      campaign: campaign ? campaign.slice(0, 60) : old.campaign,
      at: now,
    }));
  } catch {
    // Sem armazenamento: o cadastro funciona igual, sem o anúncio.
  }
}
