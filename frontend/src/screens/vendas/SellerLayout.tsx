import React, { createContext, useContext, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BarChart3, Building2, Home, Loader2, Megaphone, Network, Package, ShoppingBag, Tags, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import PanelShell, { type ShellGroup } from '../../components/layout/PanelShell';
import { sellerService, type SellerMe } from '../../services/commerce.service';
import { errorText } from '../../services/industry.service';

/**
 * Portal de vendas (indústria e distribuidor) na casca comum dos painéis
 * (PanelShell). Carrega a empresa uma vez e repassa às telas.
 */

const MeContext = createContext<{ me: SellerMe | null; reload: () => Promise<void> }>({ me: null, reload: async () => {} });
export const useSeller = () => useContext(MeContext);

const menuFor = (kind: SellerMe['kind'] | undefined, industryUser: boolean): ShellGroup[] => [
  {
    title: 'Vender',
    items: [
      { to: '/vendas', label: 'Hoje', icon: Home },
      { to: '/vendas/pedidos', label: 'Pedidos', icon: ShoppingBag },
      { to: '/vendas/campanhas', label: 'Campanhas', icon: Megaphone },
      { to: '/vendas/clientes', label: 'Clientes', icon: Users },
    ],
  },
  {
    title: 'Oferta',
    items: [
      { to: '/vendas/catalogo', label: 'Catálogo', icon: Package },
      { to: '/vendas/precos', label: 'Preços', icon: Tags },
      ...(kind === 'INDUSTRIA' ? [{ to: '/vendas/distribuicao', label: 'Distribuição', icon: Network }] : []),
    ],
  },
  {
    title: 'Conta',
    items: [
      { to: '/vendas/conta', label: 'Conta', icon: Building2 },
      ...(industryUser ? [{ to: '/industria', label: 'Dados de venda', icon: BarChart3 }] : []),
    ],
  },
];

const SellerLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { name, email, role, logout } = useAuth();
  const [me, setMe] = useState<SellerMe | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = async () => {
    try {
      setMe(await sellerService.me());
    } catch (e) {
      setError(errorText(e, 'Não foi possível abrir o portal agora. Tente de novo em instantes.'));
    }
  };
  useEffect(() => { void reload(); }, []);

  const out = async () => { await logout(); window.location.href = '/login'; };
  const open = me?.access || pathname.startsWith('/vendas/conta');
  const isActive = (to: string) => (to === '/vendas' ? pathname === to : pathname.startsWith(to));

  return (
    <MeContext.Provider value={{ me, reload }}>
      <PanelShell
        home="/vendas"
        name="Portal de vendas"
        tag={me ? (me.kind === 'INDUSTRIA' ? 'Vendas da indústria' : 'Vendas do distribuidor') : 'Vendas'}
        groups={menuFor(me?.kind, role === 'INDUSTRY_USER')
          .map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, active: isActive(i.to) })) }))}
        bar={['/vendas', '/vendas/pedidos', '/vendas/catalogo', '/vendas/precos']}
        user={{ name: me?.name ?? (name || email || 'Sua conta'), detail: name || email, to: '/vendas/conta' }}
        onLogout={() => { void out(); }}
      >
        <div className="workspace-stage flex min-h-0 flex-1 flex-col gap-6 overflow-x-clip">
          {error && <div className="fx-card fx-card-pad" role="alert">{error}</div>}
          {!me && !error && <p className="fx-muted" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Loader2 className="animate-spin" size={18} />Carregando…</p>}
          {me && (open ? children : <NoAccess me={me} />)}
        </div>
      </PanelShell>
    </MeContext.Provider>
  );
};

/** Vendedor em análise ou suspenso: diz o que falta. */
const NoAccess: React.FC<{ me: SellerMe }> = ({ me }) => (
  <section className="fx-forest" aria-label="Acesso às vendas">
    <h1 className="fx-title" style={{ color: 'inherit', fontSize: 'clamp(26px, 3vw, 40px)' }}>
      {me.status === 'SUSPENSO' ? 'As vendas da sua empresa estão suspensas.' : me.status === 'ENCERRADO' ? 'O cadastro de vendas foi encerrado.' : 'Seu cadastro de vendas está em análise.'}
    </h1>
    <p style={{ maxWidth: '62ch', lineHeight: 1.6, opacity: 0.9 }}>
      {me.status === 'EM_ANALISE'
        ? 'A equipe do MercadoFlow confere o CNPJ e libera as vendas. Enquanto isso, preencha a área de entrega e as condições na sua conta.'
        : 'Fale com o MercadoFlow para entender o que aconteceu.'}
      {me.status_reason ? ` Motivo: ${me.status_reason}.` : ''}
    </p>
    <p style={{ marginTop: 16 }}><Link to="/vendas/conta" className="fx-btn lime">Abrir a conta</Link></p>
  </section>
);

export default SellerLayout;
