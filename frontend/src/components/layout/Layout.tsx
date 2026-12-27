import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BAR_PAGES, pageTitle, resolveLocation, visibleGroups, visibleTabs } from '../../config/navigation';
import { activationService } from '../../services/activation.service';
import { useCached } from '../../hooks/useCached';
import type { ActivationStatus } from '../../types/activation.types';
import SubscriptionBanner from '../billing/SubscriptionBanner';
import EmailConfirmBanner from '../billing/EmailConfirmBanner';
import HistoryNotice from '../intelligence/HistoryNotice';
import { useTeamPermission } from '../../lib/teamPermissions';
import { useDecisionCount } from '../../screens/decidir/queue';
import { PhotoViewer } from '../flow/Flow';
import PanelShell from './PanelShell';

/**
 * Painel do mercado: a casca comum (PanelShell) com o menu da loja, o botão do
 * Tino e a faixa do problema que trava a loja (caixa sem mandar vendas).
 */

const daysSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Estado dos caixas, compartilhado entre as telas (o cache evita pedir de novo a cada troca). */
const useAgent = (marketId: string | null) => {
  const { data, refresh } = useCached<ActivationStatus>(marketId ? `ativacao:${marketId}` : null,
    () => activationService.getStatus(marketId!), 60_000);
  useEffect(() => {
    if (!marketId) return undefined;
    const t = setInterval(() => { void refresh(); }, 120_000);
    return () => clearInterval(t);
  }, [marketId, refresh]);
  return data?.agent ?? null;
};

/** Faixa vermelha quando os caixas pararam de mandar vendas: o número da tela está velho. */
const AgentStoppedBand: React.FC<{ agent: ActivationStatus['agent'] }> = ({ agent }) => {
  const since = agent.lastHeartbeatAt;
  const days = since ? daysSince(since) : null;
  return (
    <div className="fx-band danger" role="alert">
      <span className="dot" aria-hidden="true" />
      <p>
        <strong>
          {since
            ? `Seus caixas não mandam vendas desde ${dayMonth(since)}${days && days > 0 ? ` (há ${days} ${days === 1 ? 'dia' : 'dias'})` : ''}.`
            : 'Seus caixas não estão mandando vendas.'}
        </strong>{' '}
        Os números do painel estão parados nesse dia.
      </p>
      <Link to="/app/pdvs" className="fx-btn danger small">Religar o caixa</Link>
    </div>
  );
};

/** Papel que não altera tudo: avisa antes do clique (o servidor recusaria com 403). */
const ROLE_BAND: Partial<Record<string, string>> = {
  COMPRADOR: 'pode ver tudo e mexer em compras, pedidos e na conferência do Bipaê.',
  FINANCEIRO: 'pode ver tudo e cuidar da assinatura e dos pagamentos.',
  LEITURA: 'pode ver tudo, mas não mudar nada.',
};
const RoleBand: React.FC = () => {
  const { teamRole, label } = useTeamPermission();
  const text = teamRole ? ROLE_BAND[teamRole] : undefined;
  if (!text) return null;
  return (
    <div className="fx-band" role="note" style={{ fontSize: 14.5 }}>
      <p><strong>Você entrou como {label}:</strong> {text} O resto, só o dono ou o gerente mudam.</p>
    </div>
  );
};

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search } = useLocation();
  const { role, name, email, logout, marketId } = useAuth();
  const viewer = { isAdmin: role === 'ADMIN', isOwner: role === 'MARKET_OWNER' };
  const { page, tab } = resolveLocation(pathname, search);
  const decisions = useDecisionCount(marketId);
  const agent = useAgent(marketId ?? null);
  const agentStopped = !!agent && !agent.online && agent.pairedPdvs > 0;

  return (
    <PanelShell
      home="/app"
      name="MercadoFlow"
      groups={visibleGroups(viewer).map((g) => ({
        title: g.title,
        items: g.pages.map((p) => ({
          to: p.to, label: p.label, icon: p.icon, active: p.to === page?.to,
          badge: p.to === '/app/decidir' ? decisions : undefined,
        })),
      }))}
      bar={BAR_PAGES}
      tabs={page ? visibleTabs(page, viewer).map((t) => ({ to: t.to, label: t.label, active: t.to === tab?.to })) : []}
      pageName={pageTitle(pathname, search)}
      user={{ name: name || email || 'Sua conta', detail: name ? email : null, to: '/app/configuracoes' }}
      onLogout={() => { void logout(); }}
      ask={{ to: '/app/perguntar', label: 'Perguntar ao Tino', icon: MessageCircle, active: pathname === '/app/perguntar' }}
      band={agentStopped && pathname !== '/app/pdvs' ? <AgentStoppedBand agent={agent} /> : null}
    >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(14px, 1.6vw, 22px)' }}>
          <SubscriptionBanner />
          <EmailConfirmBanner />
          <RoleBand />
          {/* Aviso de histórico só onde se lê o todo: no resto, era ruído em toda página (F1). */}
          {(pathname === '/app' || pathname === '/app/configuracoes') && <HistoryNotice detailed={pathname === '/app/configuracoes'} />}
          {children}
        </div>
      <PhotoViewer />
    </PanelShell>
  );
};

export default Layout;
