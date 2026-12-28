import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cache de dados da tela no navegador ("stale-while-revalidate").
 *
 * Voltar a uma tela mostra na hora o último dado que ela teve e atualiza em
 * segundo plano; duas chamadas iguais ao mesmo tempo viram uma. A chave sempre
 * inclui o mercado, então dados de uma loja nunca aparecem em outra, e o cache
 * é limpo ao sair da conta.
 */

interface Entry { data: unknown; at: number }

const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();

// ── Guardado entre visitas ──────────────────────────────────────────────────
// Só os números das telas de abertura ficam no aparelho: ao voltar no mesmo dia, o
// painel mostra o último dado na hora e atualiza por trás. Nada de cliente final entra
// aqui, e tudo some ao sair da conta ou quando outra pessoa entra.
const PERSISTED = /^(operacao|recs|tino|ativacao|completude|assinatura):/;
const STORE_PREFIX = 'mf.tela:';
const OWNER_KEY = 'mf.tela-dono';
const MAX_AGE_MS = 12 * 60 * 60_000;
const MAX_CHARS = 200_000;

/** O arquivo de entrada muda a cada versão publicada: dado de versão anterior não é lido. */
const release = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '';

const store = (key: string, entry: Entry) => {
  if (!PERSISTED.test(key)) return;
  try {
    const text = JSON.stringify({ ...entry, v: release() });
    if (text.length <= MAX_CHARS) localStorage.setItem(STORE_PREFIX + key, text);
    else localStorage.removeItem(STORE_PREFIX + key);
  } catch { /* sem espaço ou sem armazenamento: segue só na memória */ }
};

const eraseStored = (prefix = '') => {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(STORE_PREFIX + prefix)).forEach((k) => localStorage.removeItem(k));
  } catch { /* sem armazenamento */ }
};

/** Memória primeiro; sem ela, o que ficou guardado hoje nesta versão do painel. */
const read = (key: string): Entry | undefined => {
  const hit = cache.get(key);
  if (hit || !PERSISTED.test(key)) return hit;
  try {
    const text = localStorage.getItem(STORE_PREFIX + key);
    if (!text) return undefined;
    const saved = JSON.parse(text) as Entry & { v: string };
    const sameDay = new Date(saved.at).toDateString() === new Date().toDateString();
    if (saved.v !== release() || !sameDay || Date.now() - saved.at > MAX_AGE_MS) {
      localStorage.removeItem(STORE_PREFIX + key);
      return undefined;
    }
    const entry = { data: saved.data, at: saved.at };
    cache.set(key, entry);
    return entry;
  } catch {
    return undefined;
  }
};

/** Chamado ao saber quem entrou: outra pessoa no mesmo aparelho não vê os dados da anterior. */
export const setCacheOwner = (userId: string) => {
  try {
    if (localStorage.getItem(OWNER_KEY) === userId) return;
    clearCached();
    localStorage.setItem(OWNER_KEY, userId);
  } catch { /* sem armazenamento */ }
};

/** Último dado conhecido da chave, sem buscar. */
export const peekCached = <T,>(key: string): T | undefined => read(key)?.data as T | undefined;

/** Vale enquanto a conta for a mesma: resposta que chega depois de sair não é guardada. */
let session = 0;

const notify = (key: string) => listeners.get(key)?.forEach((fn) => fn());

/** Busca com deduplicação; grava no cache e avisa quem está olhando a chave. */
export const fetchCached = <T,>(key: string, fetcher: () => Promise<T>): Promise<T> => {
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const mine = session;
  const p = fetcher()
    .then((data) => {
      if (mine === session) {
        const entry = { data, at: Date.now() };
        cache.set(key, entry);
        store(key, entry);
        notify(key);
      }
      return data;
    })
    .finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
  inflight.set(key, p);
  return p;
};

/** Marca como velhas as chaves que começam com o prefixo (ex.: depois de decidir). */
export const invalidateCached = (prefix: string) => {
  cache.forEach((e, k) => { if (k.startsWith(prefix)) e.at = 0; });
  eraseStored(prefix);
};

/** Ao sair da conta. */
export const clearCached = () => {
  session += 1;
  cache.clear();
  inflight.clear();
  eraseStored();
  try { localStorage.removeItem(OWNER_KEY); } catch { /* sem armazenamento */ }
};

export interface Cached<T> {
  data: T | undefined;
  /** Só é true quando ainda não há nada para mostrar. */
  loading: boolean;
  error: unknown;
  /** Busca de novo agora (ignora o tempo de frescor). */
  refresh: () => Promise<T | undefined>;
}

/**
 * @param key      null desliga a busca (ex.: sem mercado ainda)
 * @param staleMs  por quanto tempo o dado conta como fresco e não é buscado de novo
 */
export function useCached<T>(key: string | null, fetcher: () => Promise<T>, staleMs = 60_000): Cached<T> {
  const hit = key ? read(key) : undefined;
  const [data, setData] = useState<T | undefined>(hit?.data as T | undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(!!key && !hit);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async () => {
    if (!key) return undefined;
    try {
      const v = await fetchCached(key, () => fetcherRef.current());
      setError(null);
      return v;
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    if (!key) { setData(undefined); setLoading(false); return undefined; }
    const sync = () => setData(cache.get(key)?.data as T | undefined);
    const set = listeners.get(key) ?? new Set();
    set.add(sync);
    listeners.set(key, set);
    const entry = read(key);
    setData(entry?.data as T | undefined);
    setLoading(!entry);
    if (!entry || Date.now() - entry.at > staleMs) void refresh();
    return () => { set.delete(sync); };
  }, [key, staleMs, refresh]);

  return { data, loading, error, refresh };
}

/** Lê uma chave que outra tela já buscou, sem buscar de novo (ex.: contador no menu). */
export function usePeekCached<T>(key: string | null): T | undefined {
  const [data, setData] = useState<T | undefined>(key ? read(key)?.data as T | undefined : undefined);
  useEffect(() => {
    if (!key) { setData(undefined); return undefined; }
    const sync = () => setData(read(key)?.data as T | undefined);
    const set = listeners.get(key) ?? new Set();
    set.add(sync);
    listeners.set(key, set);
    sync();
    return () => { set.delete(sync); };
  }, [key]);
  return data;
}
