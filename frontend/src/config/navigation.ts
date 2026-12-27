import {
  ClipboardList, CreditCard, Database, Factory, Globe2, Home, Map, Megaphone, Monitor, PackageSearch,
  Settings, ShoppingCart, Sparkles, Users, type LucideIcon,
} from 'lucide-react';
import { IS_GESTAO_APP } from '../lib/nativeApp';
import { FEATURE_STATE_PRICES_ENABLED } from './features';

/**
 * Navegação do painel do mercado. Dois níveis e nada mais: a tela no menu
 * lateral e, dentro dela, uma linha de abas. Cada coisa tem um nome só, o mesmo
 * no menu, no título e nos botões. O menu, a barra do celular e os títulos leem
 * daqui.
 */

export interface PageTab {
  to: string;
  label: string;
  /** Valor de `?aba=` que abre esta parte. Sem valor, é a parte padrão da rota. */
  aba?: string;
  /** Outros valores de `aba` que caem aqui (links antigos). */
  abaAliases?: string[];
  alsoMatches?: string[];
  ownerOnly?: boolean;
}

export interface NavPage {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Outras rotas desta tela; com "/" no fim, vale o prefixo. */
  alsoMatches?: string[];
  adminOnly?: boolean;
  ownerOnly?: boolean;
  tabs?: PageTab[];
}

export interface NavGroup { title?: string; pages: NavPage[] }

export const NAV_GROUPS: NavGroup[] = [
  {
    pages: [
      {
        to: '/app', label: 'Início', icon: Home,
        tabs: [
          { to: '/app', label: 'Hoje' },
          { to: '/app/rede', label: 'Semana e lojas' },
          { to: '/app/clientes', label: 'Clientes' },
        ],
      },
      {
        to: '/app/decidir', label: 'Decidir', icon: Sparkles, alsoMatches: ['/app/copiloto', '/app/inteligencia'],
        tabs: [
          { to: '/app/decidir', label: 'Para decidir' },
          { to: '/app/decidir?aba=resultado', label: 'No que deu', aba: 'resultado' },
          { to: '/app/decidir?aba=como', label: 'Como o Tino trabalha', aba: 'como' },
        ],
      },
    ],
  },
  {
    title: 'Comprar',
    pages: [
      { to: '/app/lista-compras', label: 'Pedidos', icon: ShoppingCart },
      {
        to: '/app/compras-digitais', label: 'Fornecedores', icon: Factory,
        tabs: [
          { to: '/app/compras-digitais', label: 'Catálogos', aba: 'comprar' },
          { to: '/app/compras-digitais?aba=campanhas', label: 'Ofertas recebidas', aba: 'campanhas' },
          { to: '/app/compras-digitais?aba=pedidos', label: 'Pedidos digitais', aba: 'pedidos' },
          { to: '/app/lista-compras?aba=fornecedores', label: 'Seus contatos', aba: 'fornecedores' },
          { to: '/app/vendedores', label: 'Quem pode ver a loja', ownerOnly: true },
        ],
      },
    ],
  },
  {
    title: 'Produtos',
    pages: [
      { to: '/app/produtos', label: 'Produtos', icon: PackageSearch, alsoMatches: ['/app/produtos/'] },
      { to: '/app/contar', label: 'Contar estoque', icon: ClipboardList },
    ],
  },
  {
    title: 'Vender',
    pages: [
      {
        to: '/app/promocoes', label: 'Ofertas', icon: Megaphone,
        tabs: [
          { to: '/app/encartes', label: 'Encartes', alsoMatches: ['/app/encartes/'] },
          { to: '/app/promocoes', label: 'Campanhas' },
          { to: '/app/promocoes?aba=resultado', label: 'Resultado', aba: 'resultado' },
        ],
      },
      { to: '/app/mapa-loja', label: 'Planta da loja', icon: Map },
    ],
  },
  {
    title: 'Loja',
    pages: [
      {
        to: '/app/pdvs', label: 'Caixas e ERP', icon: Monitor,
        tabs: [
          { to: '/app/pdvs', label: 'Seus caixas' },
          { to: '/app/pdvs?aba=ligar', label: 'Ligar um caixa', aba: 'ligar', abaAliases: ['agente', 'download'], alsoMatches: ['/app/download-agente'] },
          { to: '/app/integracoes', label: 'ERP' },
        ],
      },
      { to: '/app/equipe', label: 'Equipe', icon: Users, ownerOnly: true },
      {
        to: '/app/assinatura', label: 'Plano e pagamento', icon: CreditCard, alsoMatches: ['/app/planos'],
        // No app Gestão as duas rotas mostram só o plano atual (regra das lojas de aplicativo).
        tabs: IS_GESTAO_APP ? undefined : [
          { to: '/app/assinatura', label: 'Seu plano' },
          { to: '/app/planos', label: 'Comparar planos' },
        ],
      },
      { to: '/app/configuracoes', label: 'Conta', icon: Settings, alsoMatches: ['/app/privacidade-clientes'] },
    ],
  },
  {
    title: 'Administração',
    pages: [
      { to: '/app/admin/catalogo', label: 'Catálogo global', icon: Database, adminOnly: true },
      ...(FEATURE_STATE_PRICES_ENABLED
        ? [{ to: '/app/admin/precos-estaduais', label: 'Preços por estado', icon: Globe2, adminOnly: true }]
        : []),
    ],
  },
];

/** Barra do pé do celular (o quinto lugar é o Menu). */
export const BAR_PAGES = ['/app', '/app/decidir', '/app/lista-compras', '/app/produtos'];

const pathOf = (to: string) => to.split('?')[0];
const matches = (list: string[] | undefined, pathname: string) =>
  (list ?? []).some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p));

/** Aba aberta: a que declara o `?aba=` atual ou, sem ele, a padrão da rota. */
const activeTab = (page: NavPage, pathname: string, aba: string | null) => {
  const here = (page.tabs ?? []).filter((t) => pathOf(t.to) === pathname || matches(t.alsoMatches, pathname));
  const exact = aba ? here.find((t) => t.aba === aba || t.abaAliases?.includes(aba)) : undefined;
  if (exact) return exact;
  // Sem ?aba= (ou com um valor de outra tela), vale a parte que abre pela rota limpa.
  return here.find((t) => !t.to.includes('?') || matches(t.alsoMatches, pathname));
};

const pageMatches = (page: NavPage, pathname: string, aba: string | null) =>
  page.to === pathname || matches(page.alsoMatches, pathname) || !!activeTab(page, pathname, aba);

/** Tela e aba da rota atual; nulas em telas fora do menu (ex.: Perguntar ao Tino). */
export const resolveLocation = (pathname: string, search = ''): { page: NavPage | null; tab: PageTab | null } => {
  const query = new URLSearchParams(search);
  // ?config=1 é o endereço antigo de "Como o Tino trabalha".
  const aba = query.get('aba') ?? (query.get('config') === '1' ? 'como' : null);
  const pages = NAV_GROUPS.flatMap((g) => g.pages);
  // Uma aba declarada para este ?aba= manda mais que a tela da mesma rota:
  // "Seus contatos" abre em /app/lista-compras, mas pertence a Fornecedores.
  if (aba) {
    const owner = pages.find((p) => p.tabs?.some((t) => pathOf(t.to) === pathname && t.aba === aba));
    if (owner) return { page: owner, tab: activeTab(owner, pathname, aba) ?? null };
  }
  const page = pages.find((p) => pageMatches(p, pathname, aba)) ?? null;
  return { page, tab: page ? activeTab(page, pathname, aba) ?? null : null };
};

interface Viewer { isAdmin: boolean; isOwner: boolean }
const allowed = (x: { adminOnly?: boolean; ownerOnly?: boolean }, v: Viewer) =>
  (!x.adminOnly || v.isAdmin) && (!x.ownerOnly || v.isOwner || v.isAdmin);

/** Menu do papel de quem entrou. */
export const visibleGroups = (viewer: Viewer) =>
  NAV_GROUPS.map((g) => ({ ...g, pages: g.pages.filter((p) => allowed(p, viewer)) })).filter((g) => g.pages.length > 0);

export const visibleTabs = (page: NavPage, viewer: Viewer) => (page.tabs ?? []).filter((t) => allowed(t, viewer));

/** Nomes de telas que não estão no menu. */
const TITLES: [RegExp, string][] = [
  [/^\/app\/perguntar$/, 'Perguntar ao Tino'],
  [/^\/app\/download-agente$/, 'Programa do caixa'],
  [/^\/app\/produtos\/.+/, 'Produto'],
];

/** Nome da tela atual, como aparece no título da página. */
export const pageTitle = (pathname: string, search = '') =>
  TITLES.find(([re]) => re.test(pathname))?.[1] ?? resolveLocation(pathname, search).page?.label ?? 'Início';
