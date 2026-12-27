import React from 'react';
import {
  Bot, ClipboardCheck, CreditCard, Database, Factory, Globe2, Home, LayoutTemplate, Palette, Plug, Receipt, ShoppingBag, Sparkles, Store, Users,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useSuperAdminAuth } from '../../context/SuperAdminAuthContext';
import { FEATURE_OFFER_TEMPLATES_ENABLED, FEATURE_STATE_PRICES_ENABLED } from '../../config/features';
import PanelShell, { type ShellGroup, type ShellItem, type ShellTab } from './PanelShell';

const GROUPS: ShellGroup[] = [
  { items: [{ to: '/super-admin', label: 'Visão geral', icon: Home }] },
  {
    title: 'Clientes',
    items: [
      { to: '/super-admin/clientes', label: 'Clientes', icon: Store },
      { to: '/super-admin/saas', label: 'Contas e usuários', icon: Users },
      { to: '/super-admin/assinaturas', label: 'Assinaturas', icon: CreditCard },
      { to: '/super-admin/cobranca', label: 'Cobrança', icon: Receipt },
    ],
  },
  {
    title: 'Indústria',
    items: [
      { to: '/super-admin/industria', label: 'Indústrias', icon: Factory },
      { to: '/super-admin/vendas', label: 'Vendas às lojas', icon: ShoppingBag },
    ],
  },
  {
    title: 'Dados',
    items: [
      { to: '/super-admin/catalogo', label: 'Catálogo global', icon: Database },
      ...(FEATURE_STATE_PRICES_ENABLED ? [{ to: '/super-admin/precos-estaduais', label: 'Preços por estado', icon: Globe2 }] : []),
      { to: '/super-admin/crawler', label: 'Coletas', icon: Bot },
      { to: '/super-admin/parceiros', label: 'Parceiros ERP', icon: Plug },
    ],
  },
  {
    title: 'Conteúdo',
    items: [
      { to: '/super-admin/temas', label: 'Temas de encarte', icon: Palette },
      ...(FEATURE_OFFER_TEMPLATES_ENABLED ? [{ to: '/ofertas?workspace=super-admin', label: 'Modelos de oferta', icon: LayoutTemplate }] : []),
      { to: '/super-admin/confere', label: 'Bipaê', icon: ClipboardCheck },
    ],
  },
  { title: 'Sistema', items: [{ to: '/super-admin/ia', label: 'IA e APIs', icon: Sparkles }] },
];

const INDUSTRY_TABS = [
  { to: '/super-admin/industria', label: 'Empresas' },
  { to: '/super-admin/industria/dados', label: 'Privacidade e dados' },
  { to: '/super-admin/industria/cobranca', label: 'Cobrança' },
];

/** Painel do super-admin: a casca comum com a lateral escura. */
const SuperAdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { logout, name, email } = useSuperAdminAuth();
  const isActive = (i: ShellItem) => (i.to === '/super-admin' ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`));
  const tabs: ShellTab[] = pathname.startsWith('/super-admin/industria')
    ? INDUSTRY_TABS.map((t) => ({ ...t, active: t.to === pathname })) : [];

  return (
    <PanelShell
      dark
      home="/super-admin"
      name="Super-admin"
      tag="Super-admin"
      groups={GROUPS.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, active: isActive(i) })) }))}
      bar={['/super-admin', '/super-admin/clientes', '/super-admin/cobranca', '/super-admin/crawler']}
      tabs={tabs}
      user={{ name: name || 'Super-admin', detail: email }}
      onLogout={() => { void logout(); }}
      className="super-admin-workspace"
    >
      <div className="workspace-stage flex min-h-0 flex-1 flex-col gap-6 overflow-x-clip">{children}</div>
    </PanelShell>
  );
};

export default SuperAdminLayout;
