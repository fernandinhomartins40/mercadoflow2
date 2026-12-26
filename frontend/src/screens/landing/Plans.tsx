import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import subscriptionService, { PlanDescriptor, featureText, formatPrice } from '../../services/subscription.service';
import { BTN_PRIMARY, Container, LANDING, SectionTitle } from './theme';

/** Quantos itens o plano mostra no celular antes do "Ver mais" (do tablet em diante, todos). */
const MOBILE_ITEMS = 4;

/** Texto do botão de cada plano: o mesmo da Landing anterior. */
const planCta = (p: PlanDescriptor) => {
  if (p.free || p.monthlyPriceCents === 0) return 'Começar grátis';
  if (p.custom || p.monthlyPriceCents < 0) return 'Falar com vendas';
  return `Escolher ${p.name}`;
};

/**
 * Seção "Planos". Nome, preço, limites e recursos vêm sempre da API pública
 * (GET /api/v1/plans), nunca de valores fixos aqui. Se a API falhar, os cards
 * somem e fica só o "Ver planos" levando ao cadastro.
 */
const Plans: React.FC = () => {
  const [plans, setPlans] = useState<PlanDescriptor[] | null>(null);
  const [plansFailed, setPlansFailed] = useState(false);
  // No celular cada plano mostra só os primeiros itens; "Ver mais" abre a lista toda.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    subscriptionService
      .getPublicPlans()
      .then((list) => {
        if (cancelled) return;
        // Resposta fora do formato (ex.: HTML de um proxy) não pode derrubar a página inteira.
        if (Array.isArray(list) && list.length) setPlans(list);
        else setPlansFailed(true);
      })
      .catch(() => {
        if (!cancelled) setPlansFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loading = !plans && !plansFailed;
  // Computador: 4 colunas. Tablet: 2 colunas. Celular: um plano por linha.
  const grid = plans && plans.length >= 4 ? 'md:grid-cols-2 lg:grid-cols-4 lg:gap-4' : 'md:grid-cols-2 lg:grid-cols-3';

  return (
    <section id="planos" className="scroll-mt-20 pb-16 sm:pb-24" style={{ background: LANDING.surface }}>
      <Container>
        <SectionTitle
          badge="Planos"
          title="Escolha o plano ideal para a sua loja."
          subtitle="Comece grátis e evolua conforme a sua necessidade."
        />

        <div className="mt-10 sm:mt-14" aria-busy={loading}>
          {loading && (
            <p className="text-sm" style={{ color: LANDING.muted }} role="status">
              Carregando planos...
            </p>
          )}

          {plansFailed && (
            <Link to="/register" className={BTN_PRIMARY}>
              Ver planos <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          )}

          {plans && (
            <div className={`grid grid-cols-1 gap-4 md:gap-5 ${grid}`}>
              {plans.map((p) => {
                const highlight = p.code === 'PROFISSIONAL';
                const items = [
                  ...(p.highlights || []),
                  ...(p.features || []).filter((f) => f.enabled).map(featureText),
                ];
                const paid = p.monthlyPriceCents > 0;
                const open = !!expanded[p.code];
                const hiddenCount = open ? 0 : Math.max(0, items.length - MOBILE_ITEMS);
                return (
                  <article
                    key={p.code}
                    // Abaixo de 768 px o card vira linha: nome e preço no topo, itens no meio e botão embaixo
                    // (de 640 a 767 px: nome | itens | preço e botão). Do tablet em diante, card em coluna.
                    className={`relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 rounded-[20px] p-5 sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] sm:items-start md:flex md:flex-col md:items-stretch md:gap-0 md:p-6 lg:p-5 xl:p-7`}
                    style={
                      highlight
                        ? { background: LANDING.lime, border: `1px solid ${LANDING.lime}` }
                        : { background: LANDING.surface, border: `1px solid ${LANDING.line}` }
                    }
                  >
                    <div className="col-start-1 row-start-1 min-w-0">
                      <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xl font-extrabold" style={{ color: LANDING.pine }}>
                        {p.name}
                        {highlight && (
                          <span className="rounded-full px-2.5 py-1 text-xs font-bold leading-none text-white" style={{ background: LANDING.pine, letterSpacing: 0 }}>
                            Recomendado
                          </span>
                        )}
                      </h3>
                      {p.description && (
                        <p className="mt-1.5 text-[13px] leading-relaxed md:min-h-[4rem] md:text-sm" style={{ color: highlight ? LANDING.pine : LANDING.muted }}>
                          {p.description}
                        </p>
                      )}
                    </div>
                    <div className="col-start-2 row-start-1 flex flex-col items-end gap-0 text-right sm:col-start-3 md:mt-5 md:flex-row md:flex-wrap md:items-baseline md:gap-1 md:text-left">
                      <span
                        className="whitespace-nowrap text-xl font-extrabold tracking-tight md:text-3xl lg:text-[1.65rem] xl:text-[2rem]"
                        style={{ color: LANDING.pine }}
                      >
                        {formatPrice(p.monthlyPriceCents)}
                      </span>
                      {paid && (
                        <span className="text-xs md:text-sm" style={{ color: highlight ? LANDING.pine : LANDING.muted }}>
                          /mês
                        </span>
                      )}
                    </div>
                    <ul
                      className="col-span-2 row-start-2 flex flex-col gap-1.5 sm:col-span-1 sm:col-start-2 sm:row-span-2 sm:row-start-1 md:mt-5 md:gap-2.5"
                      aria-label={`O que o plano ${p.name} inclui`}
                    >
                      {items.map((f, i) => (
                        <li
                          key={f}
                          className={`items-start gap-2 text-[13px] md:flex md:text-sm ${hiddenCount > 0 && i >= MOBILE_ITEMS ? 'hidden' : 'flex'}`}
                          style={{ color: highlight ? LANDING.pine : LANDING.text }}
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} style={{ color: highlight ? LANDING.pine : LANDING.action }} aria-hidden />
                          <span className="min-w-0 break-words">{f}</span>
                        </li>
                      ))}
                      {hiddenCount > 0 && (
                        <li className="md:hidden">
                          <button
                            type="button"
                            onClick={() => setExpanded((prev) => ({ ...prev, [p.code]: true }))}
                            className="min-h-[44px] text-[13px] font-semibold underline-offset-2 hover:underline"
                            style={{ color: highlight ? LANDING.pine : LANDING.action }}
                          >
                            Ver mais {hiddenCount} {hiddenCount === 1 ? 'recurso' : 'recursos'}
                          </button>
                        </li>
                      )}
                    </ul>
                    <div className="col-span-2 row-start-3 sm:col-span-1 sm:col-start-3 sm:row-start-2 md:mt-auto md:pt-6">
                      <Link
                        to="/register"
                        className={`inline-flex min-h-[48px] w-full items-center justify-center whitespace-nowrap rounded-full border-[1.5px] px-5 text-center text-[15px] font-bold no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004831] lg:px-3 ${
                          highlight
                            ? 'border-[#004831] bg-[#004831] text-white hover:bg-[#002f25]'
                            : 'border-[#007741] bg-white text-[#004831] hover:bg-[#ecfff1]'
                        }`}
                      >
                        {planCta(p)}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </Container>
    </section>
  );
};

export default Plans;
