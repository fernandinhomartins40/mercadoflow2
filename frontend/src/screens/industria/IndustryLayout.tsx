import React, { Suspense, createContext, lazy, useContext, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3, Building2, Loader2, Map as MapIcon, Package, PieChart, ShieldCheck, ShoppingBag,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { industryService, type IndustryMe } from '../../services/industry.service';
import PanelShell, { type ShellGroup } from '../../components/layout/PanelShell';
import { ChartSkeleton } from '../../components/charts/chartKit';

const BarsChart = lazy(() => import('../../components/charts/BarsChart'));

/**
 * Portal da indústria na casca comum dos painéis (PanelShell). Carrega a
 * empresa e o contrato uma vez e repassa às telas.
 */

const MeContext = createContext<{ me: IndustryMe | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });
export const useIndustry = () => useContext(MeContext);

const GROUPS: ShellGroup[] = [
  {
    title: 'Dados',
    items: [
      { to: '/industria', label: 'Hoje', icon: BarChart3 },
      { to: '/industria/mapa', label: 'Mapa', icon: MapIcon },
      { to: '/industria/produtos', label: 'Produtos', icon: Package },
      { to: '/industria/categoria', label: 'Categoria', icon: PieChart },
    ],
  },
  {
    title: 'Conta',
    items: [
      { to: '/industria/conta', label: 'Contrato e cobertura', icon: Building2 },
      { to: '/vendas', label: 'Vender às lojas', icon: ShoppingBag },
    ],
  },
];

const IndustryLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { name, email, logout } = useAuth();
  const [me, setMe] = useState<IndustryMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = async () => {
    try {
      setMe(await industryService.me());
    } catch {
      setError('Não foi possível abrir o portal agora. Tente de novo em instantes.');
    }
  };
  useEffect(() => { reload(); }, []);

  const out = async () => { await logout(); window.location.href = '/login'; };
  const isActive = (to: string) => (to === '/industria' ? pathname === to : pathname.startsWith(to));

  return (
    <MeContext.Provider value={{ me, reload }}>
      <PanelShell
        home="/industria"
        name="Portal da indústria"
        tag="Indústria"
        groups={GROUPS.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, active: isActive(i.to) })) }))}
        bar={['/industria', '/industria/mapa', '/industria/produtos', '/industria/categoria']}
        user={{ name: me?.name ?? (name || email || 'Sua conta'), detail: name || email, to: '/industria/conta' }}
        onLogout={() => { void out(); }}
      >
        <div className="workspace-stage flex min-h-0 flex-1 flex-col gap-6 overflow-x-clip">
          {error && <div className="fx-card fx-card-pad" role="alert">{error}</div>}
          {!me && !error && <p className="fx-muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Loader2 className="animate-spin" size={18} />Carregando…</p>}
          {me && (me.access || pathname.startsWith('/industria/produtos') || pathname.startsWith('/industria/conta')
            ? children : <NoAccess me={me} />)}
        </div>
      </PanelShell>
    </MeContext.Provider>
  );
};

/** Sem contrato vigente ou empresa em análise: diz o que falta, sem dado nenhum. */
const NoAccess: React.FC<{ me: IndustryMe }> = ({ me }) => (
  <section className="fx-forest" aria-label="Acesso aos dados">
    <h1 className="fx-title" style={{ color: 'inherit', fontSize: 'clamp(26px, 3vw, 40px)' }}>
      {me.status === 'SUSPENSA' ? 'O acesso da sua empresa está suspenso.' : me.status === 'EM_ANALISE' ? 'Seu cadastro está em análise.' : 'Falta ativar o contrato.'}
    </h1>
    <p style={{ maxWidth: '62ch', lineHeight: 1.6, opacity: 0.9 }}>
      {me.message ?? 'Assim que o contrato estiver vigente, os dados dos seus produtos aparecem aqui.'}
      {me.status_reason ? ` Motivo: ${me.status_reason}.` : ''}
    </p>
    {me.status === 'ATIVA' && (
      <p style={{ marginTop: 16 }}><Link to="/industria/produtos" className="fx-btn lime">Pedir a liberação dos seus produtos</Link></p>
    )}
  </section>
);

/** Barras de uma série (Recharts, carregado só quando aparece), com tooltip e tabela. */
export const Bars: React.FC<{ points: { label: string; value: number }[]; height?: number; unit?: string; label: string }> = ({ points, height = 170, unit = '', label }) => {
  if (points.length === 0) return <p className="fx-muted">Sem dados publicados neste recorte.</p>;
  return (
    <Suspense fallback={<ChartSkeleton height={height} />}>
      <BarsChart data={points} name={label} kind="number" unit={unit} height={height} />
    </Suspense>
  );
};

/** Ficha "por que eu não vejo tudo": a regra de anonimato em linguagem simples. */
export const ANON_EXPLAIN = [
  { icon: ShieldCheck, title: 'Nunca uma loja só', text: 'Cada número soma várias lojas, e nenhuma loja sozinha pode pesar demais nele.' },
  { icon: MapIcon, title: 'Lugares pequenos ficam de fora', text: 'Bairro ou cidade com poucas lojas não aparece, para que ninguém descubra qual mercado vendeu.' },
  { icon: Package, title: 'Só os seus produtos', text: 'Você vê apenas os produtos aprovados na sua carteira. Concorrente nenhum aparece.' },
];

export default IndustryLayout;
