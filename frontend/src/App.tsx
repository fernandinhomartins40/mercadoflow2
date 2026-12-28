import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { useSuperAdminAuth } from './context/SuperAdminAuthContext';
import { buildOffersUrl, resolveOffersWorkspace } from './lib/offersApp';
import { FEATURE_OFFER_TEMPLATES_ENABLED, FEATURE_STATE_PRICES_ENABLED } from './config/features';
import { IS_GESTAO_APP } from './lib/nativeApp';

const Login = lazy(() => import('./screens/Login'));
const IndustryHome = lazy(() => import('./screens/industria/IndustryHome'));
const IndustryMap = lazy(() => import('./screens/industria/IndustryMap'));
const IndustryProducts = lazy(() => import('./screens/industria/IndustryProducts'));
const IndustryCategory = lazy(() => import('./screens/industria/IndustryCategory'));
const IndustryAccount = lazy(() => import('./screens/industria/IndustryAccount'));
const SuperAdminIndustries = lazy(() => import('./screens/SuperAdminIndustries'));
const SuperAdminIndustryData = lazy(() => import('./screens/SuperAdminIndustryData'));
const SuperAdminIndustryBilling = lazy(() => import('./screens/SuperAdminIndustryBilling'));
const ForgotPassword = lazy(() => import('./screens/ForgotPassword'));
const ResetPassword = lazy(() => import('./screens/ResetPassword'));
const ConfirmEmail = lazy(() => import('./screens/ConfirmEmail'));
const Register = lazy(() => import('./screens/Register'));
const Dashboard = lazy(() => import('./screens/Dashboard'));
const Decide = lazy(() => import('./screens/Decide'));
const DataChat = lazy(() => import('./screens/DataChat'));
const NetworkView = lazy(() => import('./screens/NetworkView'));
const CustomerIntelligence = lazy(() => import('./screens/CustomerIntelligence'));
const Products = lazy(() => import('./screens/Products'));
const ProductDetail = lazy(() => import('./screens/ProductDetail'));
const PDVs = lazy(() => import('./screens/PDVs'));
const Settings = lazy(() => import('./screens/Settings'));
const PrivacyRequests = lazy(() => import('./screens/PrivacyRequests'));
const ShoppingListPage = lazy(() => import('./screens/ShoppingList'));
const OfferDesigner = lazy(() => import('./screens/OfferDesigner'));
const ArtStudio = lazy(() => import('./screens/ArtStudio'));
const PublicEncarte = lazy(() => import('./screens/PublicEncarte'));
const ThemePreview = lazy(() => import('./screens/ThemePreview'));
const SuperAdminArtThemes = lazy(() => import('./screens/SuperAdminArtThemes'));
const ConfereApp = lazy(() => import('./screens/ConfereApp'));
const SuperAdminConfere = lazy(() => import('./screens/SuperAdminConfere'));
const SuperAdminAi = lazy(() => import('./screens/SuperAdminAi'));
const Landing = lazy(() => import('./screens/Landing'));
const IndustryLanding = lazy(() => import('./screens/IndustryLanding'));
const SellerHome = lazy(() => import('./screens/vendas/SellerHome'));
const SellerOrders = lazy(() => import('./screens/vendas/SellerOrders'));
const SellerCampaigns = lazy(() => import('./screens/vendas/SellerCampaigns'));
const SellerClients = lazy(() => import('./screens/vendas/SellerClients'));
const SellerCatalog = lazy(() => import('./screens/vendas/SellerCatalog'));
const SellerPrices = lazy(() => import('./screens/vendas/SellerPrices'));
const SellerDistribution = lazy(() => import('./screens/vendas/SellerDistribution'));
const SellerAccount = lazy(() => import('./screens/vendas/SellerAccount'));
const DigitalSuppliers = lazy(() => import('./screens/comprar/DigitalSuppliers'));
const SellerPrivacy = lazy(() => import('./screens/comprar/SellerPrivacy'));
const SuperAdminCommerce = lazy(() => import('./screens/SuperAdminCommerce'));
const PublicAgentDownload = lazy(() => import('./screens/PublicAgentDownload'));
const AgentPairing = lazy(() => import('./screens/AgentPairing'));
const Connect = lazy(() => import('./screens/Connect'));
const AgentDownload = lazy(() => import('./screens/AgentDownload'));
const AdminCatalog = lazy(() => import('./screens/AdminCatalog'));
const SuperAdminLogin = lazy(() => import('./screens/SuperAdminLogin'));
const SuperAdminDashboard = lazy(() => import('./screens/SuperAdminDashboard'));
const SuperAdminUsers = lazy(() => import('./screens/SuperAdminUsers'));
const SuperAdminSubscriptions = lazy(() => import('./screens/SuperAdminSubscriptions'));
const SuperAdminCustomers = lazy(() => import('./screens/SuperAdminCustomers'));
const SuperAdminCollections = lazy(() => import('./screens/SuperAdminCollections'));
const Plans = lazy(() => import('./screens/Plans'));
const MySubscription = lazy(() => import('./screens/MySubscription'));
const AppPlanInfo = lazy(() => import('./screens/AppPlanInfo'));
const Team = lazy(() => import('./screens/Team'));
const Integrations = lazy(() => import('./screens/Integrations'));
const StockCount = lazy(() => import('./screens/StockCount'));
const Developers = lazy(() => import('./screens/Developers'));
const Privacidade = lazy(() => import('./screens/legal/Privacidade'));
const Termos = lazy(() => import('./screens/legal/Termos'));
const SuperAdminPartners = lazy(() => import('./screens/SuperAdminPartners'));
const AcceptInvite = lazy(() => import('./screens/AcceptInvite'));
const SuperAdminCatalogManager = lazy(() => import('./screens/SuperAdminCatalogManager'));
const SuperAdminCrawlerConfig = lazy(() => import('./screens/SuperAdminCrawlerConfig'));
const SuperAdminCrawlerRunDetails = lazy(() => import('./screens/SuperAdminCrawlerRunDetails'));
const StatePriceComparison = lazy(() => import('./screens/StatePriceComparison'));
const StoreMap = lazy(() => import('./screens/StoreMap'));
const Promocoes = lazy(() => import('./screens/Promocoes'));
// CSS do painel: fica fora só do encarte público e do Bipaê (abertos no 4G).
const PanelStyles = lazy(() => import('./styles/PanelStyles'));
const ContratoOperador = lazy(() => import('./screens/legal/ContratoOperador'));
const LegalAcceptanceGate = lazy(() => import('./components/LegalAcceptanceGate'));

// A tela de abertura começa a baixar junto com a conferência do login, não depois dela.
if (/^\/(login|app)\/?$/.test(window.location.pathname)) void import('./screens/Dashboard').catch(() => undefined);

const PageLoader = () => (
  <div className="card flex min-h-[220px] items-center justify-center text-base font-medium text-[color:var(--text-muted)]">
    Carregando...
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, teamRole, role, loading, legalAcceptanceRequired } = useAuth();
  if (loading) {
    return <PageLoader />;
  }
  if (!userId) {
    return <Navigate to="/login" replace />;
  }
  // Indústria tem portal próprio e nunca abre telas de mercado.
  if (role === 'INDUSTRY_USER') {
    return <Navigate to="/industria" replace />;
  }
  // Vendedor (indústria ou distribuidor) só vende: portal de vendas.
  if (role === 'SELLER_USER') {
    return <Navigate to="/vendas" replace />;
  }
  // Conferente usa só o Confere.
  if (teamRole === 'CONFERENTE') {
    return <Navigate to="/confere/" replace />;
  }
  // S1: versão nova dos termos ainda não aceita; a tela não fecha.
  if (legalAcceptanceRequired) {
    return <LegalAcceptanceGate />;
  }
  return <>{children}</>;
};

const secure = (element: React.ReactNode) => <ProtectedRoute>{element}</ProtectedRoute>;

const IndustryRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, role, loading } = useAuth();
  if (loading) {
    return <PageLoader />;
  }
  if (!userId) {
    return <Navigate to="/login" replace />;
  }
  if (role !== 'INDUSTRY_USER') {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
};
const secureIndustry = (element: React.ReactNode) => <IndustryRoute>{element}</IndustryRoute>;

/** Portal de vendas: vendedor, ou usuário de indústria (a empresa pode ter vendedor ligado). */
const SellerRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, role, loading } = useAuth();
  if (loading) {
    return <PageLoader />;
  }
  if (!userId) {
    return <Navigate to="/login" replace />;
  }
  if (role !== 'SELLER_USER' && role !== 'INDUSTRY_USER') {
    return <Navigate to="/app" replace />;
  }
  return <>{children}</>;
};
const secureSeller = (element: React.ReactNode) => <SellerRoute>{element}</SellerRoute>;

const SuperAdminProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { userId, role, loading } = useSuperAdminAuth();
  if (loading) {
    return <PageLoader />;
  }
  if (!userId || role !== 'SUPER_ADMIN') {
    return <Navigate to="/super-admin/login" replace />;
  }
  return <>{children}</>;
};

const secureSuperAdmin = (element: React.ReactNode) => <SuperAdminProtectedRoute>{element}</SuperAdminProtectedRoute>;

const OffersAppProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const auth = useAuth();
  const superAdminAuth = useSuperAdminAuth();
  const workspace = resolveOffersWorkspace(location.search);
  const isSuperAdminMode = workspace === 'super-admin';
  const loading = isSuperAdminMode ? superAdminAuth.loading : auth.loading;

  if (loading) {
    return <PageLoader />;
  }

  if (isSuperAdminMode) {
    if (!superAdminAuth.userId || superAdminAuth.role !== 'SUPER_ADMIN') {
      return <Navigate to="/super-admin/login" replace />;
    }
  } else if (!auth.userId) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

const secureOffers = (element: React.ReactNode) => <OffersAppProtectedRoute>{element}</OffersAppProtectedRoute>;

const disabledModuleRedirect = <Navigate to="/app" replace />;
const disabledSuperAdminModuleRedirect = <Navigate to="/super-admin" replace />;

const OffersWorkspaceRedirect: React.FC<{ targetPath: string; workspace: 'admin' | 'super-admin' }> = ({ targetPath, workspace }) => {
  const location = useLocation();
  return <Navigate to={buildOffersUrl(targetPath, workspace, location.search)} replace />;
};

const OffersSheetRedirect: React.FC<{ sheet: 'campaigns' | 'media'; defaultWorkspace?: 'admin' | 'super-admin' }> = ({ sheet, defaultWorkspace = 'admin' }) => {
  const location = useLocation();
  const workspace = location.search ? resolveOffersWorkspace(location.search) : defaultWorkspace;
  const params = new URLSearchParams(location.search);
  params.set('sheet', sheet);
  return <Navigate to={buildOffersUrl('/ofertas', workspace, params.toString())} replace />;
};

const App: React.FC = () => {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/encarte/:slug" element={<PublicEncarte />} />
        <Route path="/temas/previa/:id" element={<ThemePreview />} />
        <Route path="/confere/*" element={<ConfereApp />} />
        {/* Contrato de operador (DPA): página leve, fora do CSS do painel. */}
        <Route path="/contrato-operador" element={<ContratoOperador />} />
        <Route element={<PanelStyles />}>
        <Route path="/login" element={<Login />} />
        <Route path="/esqueci-senha" element={<ForgotPassword />} />
        <Route path="/redefinir-senha" element={<ResetPassword />} />
        <Route path="/confirmar-email" element={<ConfirmEmail />} />
        <Route path="/aceitar-convite" element={<AcceptInvite />} />
        <Route path="/register" element={<Register />} />
        <Route path="/super-admin/login" element={<SuperAdminLogin />} />
        {/* App MercadoFlow Gestão: abre direto no painel (sem login, o painel manda para /login). */}
        <Route path="/" element={IS_GESTAO_APP ? <Navigate to="/app" replace /> : <Landing />} />
        <Route path="/para-industria" element={<IndustryLanding />} />
        <Route path="/download-agente" element={<PublicAgentDownload />} />
        <Route path="/baixar-agente" element={<Navigate to="/download-agente" replace />} />
        <Route path="/parear-agente" element={<AgentPairing />} />
        <Route path="/conectar" element={<Connect />} />
        <Route path="/desenvolvedores" element={<Developers />} />
        <Route path="/privacidade" element={<Privacidade />} />
        <Route path="/termos" element={<Termos />} />

        <Route path="/app" element={secure(<Dashboard />)} />
        <Route path="/app/decidir" element={secure(<Decide />)} />
        <Route path="/app/inteligencia" element={<Navigate to="/app/decidir" replace />} />
        <Route path="/app/perguntar" element={secure(<DataChat />)} />
        <Route path="/app/copiloto" element={<Navigate to="/app/decidir" replace />} />
        <Route path="/app/rede" element={secure(<NetworkView />)} />
        <Route path="/app/clientes" element={secure(<CustomerIntelligence />)} />
        <Route path="/app/produtos" element={secure(<Products />)} />
        <Route path="/app/produtos/:productId" element={secure(<ProductDetail />)} />
        <Route path="/app/cesta" element={<Navigate to="/app/produtos" replace />} />
        <Route path="/app/alertas" element={<Navigate to="/app" replace />} />
        <Route path="/app/lista-compras" element={secure(<ShoppingListPage />)} />
        <Route path="/app/compras-digitais" element={secure(<DigitalSuppliers />)} />
        <Route path="/app/vendedores" element={secure(<SellerPrivacy />)} />
        <Route path="/app/pedidos" element={<Navigate to="/app/lista-compras" replace />} />
        <Route path="/app/mapa-loja" element={secure(<StoreMap />)} />
        <Route path="/app/encartes" element={secure(<ArtStudio />)} />
        <Route path="/app/encartes/:campaignId" element={secure(<ArtStudio />)} />
        <Route path="/app/ofertas" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersWorkspaceRedirect targetPath="/ofertas" workspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/ofertas/campanhas" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersSheetRedirect sheet="campaigns" defaultWorkspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/ofertas/inicio" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersSheetRedirect sheet="campaigns" defaultWorkspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/ofertas/modelos" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersWorkspaceRedirect targetPath="/ofertas" workspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/ofertas/designer" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersWorkspaceRedirect targetPath="/ofertas" workspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/ofertas/jobs" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersSheetRedirect sheet="media" defaultWorkspace="admin" /> : disabledModuleRedirect} />
        <Route path="/app/pdvs" element={secure(<PDVs />)} />
        <Route path="/app/campanhas" element={<Navigate to="/app/promocoes" replace />} />
        <Route path="/app/previsao-demanda" element={<Navigate to="/app/produtos" replace />} />
        <Route path="/app/promocoes" element={secure(<Promocoes />)} />
        <Route path="/app/configuracoes" element={secure(<Settings />)} />
        <Route path="/app/privacidade-clientes" element={secure(<PrivacyRequests />)} />
        {/* No app, plano só informativo: as lojas não deixam vender a assinatura por fora delas. */}
        <Route path="/app/planos" element={secure(IS_GESTAO_APP ? <AppPlanInfo /> : <Plans />)} />
        <Route path="/app/assinatura" element={secure(IS_GESTAO_APP ? <AppPlanInfo /> : <MySubscription />)} />
        <Route path="/app/equipe" element={secure(<Team />)} />
        <Route path="/app/integracoes" element={secure(<Integrations />)} />
        <Route path="/app/contar" element={secure(<StockCount />)} />
        <Route path="/app/download-agente" element={secure(<AgentDownload />)} />
        <Route path="/app/admin/catalogo" element={secure(<AdminCatalog />)} />
        <Route path="/app/precos-estaduais" element={FEATURE_STATE_PRICES_ENABLED ? <Navigate to="/app/admin/precos-estaduais" replace /> : disabledModuleRedirect} />
        <Route path="/app/admin/precos-estaduais" element={FEATURE_STATE_PRICES_ENABLED ? secure(<StatePriceComparison />) : disabledModuleRedirect} />

        <Route path="/super-admin" element={secureSuperAdmin(<SuperAdminDashboard />)} />
        <Route path="/super-admin/saas" element={secureSuperAdmin(<SuperAdminUsers />)} />
        <Route path="/super-admin/assinaturas" element={secureSuperAdmin(<SuperAdminSubscriptions />)} />
        <Route path="/super-admin/clientes" element={secureSuperAdmin(<SuperAdminCustomers />)} />
        <Route path="/super-admin/cobranca" element={secureSuperAdmin(<SuperAdminCollections />)} />
        <Route path="/super-admin/usuarios" element={<Navigate to="/super-admin/saas" replace />} />
        <Route path="/super-admin/catalogo" element={secureSuperAdmin(<SuperAdminCatalogManager />)} />
        <Route path="/super-admin/precos-estaduais" element={FEATURE_STATE_PRICES_ENABLED ? secureSuperAdmin(<StatePriceComparison />) : disabledSuperAdminModuleRedirect} />
        <Route path="/super-admin/ofertas" element={FEATURE_OFFER_TEMPLATES_ENABLED ? <OffersWorkspaceRedirect targetPath="/ofertas" workspace="super-admin" /> : disabledSuperAdminModuleRedirect} />
        <Route path="/super-admin/crawler" element={secureSuperAdmin(<SuperAdminCrawlerConfig />)} />
        <Route path="/super-admin/temas" element={secureSuperAdmin(<SuperAdminArtThemes />)} />
        <Route path="/super-admin/confere" element={secureSuperAdmin(<SuperAdminConfere />)} />
        <Route path="/super-admin/parceiros" element={secureSuperAdmin(<SuperAdminPartners />)} />
        <Route path="/super-admin/industria" element={secureSuperAdmin(<SuperAdminIndustries />)} />
        <Route path="/super-admin/industria/dados" element={secureSuperAdmin(<SuperAdminIndustryData />)} />
        <Route path="/super-admin/industria/cobranca" element={secureSuperAdmin(<SuperAdminIndustryBilling />)} />
        <Route path="/industria" element={secureIndustry(<IndustryHome />)} />
        <Route path="/industria/mapa" element={secureIndustry(<IndustryMap />)} />
        <Route path="/industria/produtos" element={secureIndustry(<IndustryProducts />)} />
        <Route path="/industria/categoria" element={secureIndustry(<IndustryCategory />)} />
        <Route path="/industria/conta" element={secureIndustry(<IndustryAccount />)} />
        <Route path="/super-admin/vendas" element={secureSuperAdmin(<SuperAdminCommerce />)} />
        <Route path="/vendas" element={secureSeller(<SellerHome />)} />
        <Route path="/vendas/pedidos" element={secureSeller(<SellerOrders />)} />
        <Route path="/vendas/campanhas" element={secureSeller(<SellerCampaigns />)} />
        <Route path="/vendas/clientes" element={secureSeller(<SellerClients />)} />
        <Route path="/vendas/catalogo" element={secureSeller(<SellerCatalog />)} />
        <Route path="/vendas/precos" element={secureSeller(<SellerPrices />)} />
        <Route path="/vendas/distribuicao" element={secureSeller(<SellerDistribution />)} />
        <Route path="/vendas/conta" element={secureSeller(<SellerAccount />)} />
        <Route path="/super-admin/ia" element={secureSuperAdmin(<SuperAdminAi />)} />
        <Route path="/super-admin/temas/:themeId" element={secureSuperAdmin(<SuperAdminArtThemes />)} />
        <Route path="/super-admin/crawler/runs/:runId" element={secureSuperAdmin(<SuperAdminCrawlerRunDetails />)} />

        <Route path="/ofertas" element={FEATURE_OFFER_TEMPLATES_ENABLED ? secureOffers(<OfferDesigner />) : disabledModuleRedirect} />
        <Route path="/ofertas/campanhas" element={FEATURE_OFFER_TEMPLATES_ENABLED ? secureOffers(<OffersSheetRedirect sheet="campaigns" />) : disabledModuleRedirect} />
        <Route path="/ofertas/jobs" element={FEATURE_OFFER_TEMPLATES_ENABLED ? secureOffers(<OffersSheetRedirect sheet="media" />) : disabledModuleRedirect} />

        <Route path="/produtos" element={<Navigate to="/app/produtos" replace />} />
        <Route path="/cesta" element={<Navigate to="/app/cesta" replace />} />
        <Route path="/alertas" element={<Navigate to="/app/alertas" replace />} />
        <Route path="/lista-compras" element={<Navigate to="/app/lista-compras" replace />} />
        <Route path="/pdvs" element={<Navigate to="/app/pdvs" replace />} />
        <Route path="/campanhas" element={<Navigate to="/app/campanhas" replace />} />
        <Route path="/previsao-demanda" element={<Navigate to="/app/previsao-demanda" replace />} />
        <Route path="/configuracoes" element={<Navigate to="/app/configuracoes" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export default App;
