import React from 'react';
import { Check, TrendingUp } from 'lucide-react';
import { Container, H2_CLASS, LANDING, SectionBadge } from './theme';

/**
 * O que o lojista recebe de fato: o motor de oportunidades roda toda madrugada
 * (OpportunityDetectionJob, 03:30 de Brasília) e alimenta as telas Hoje e
 * Decidir. Os alertas de hora em hora (AlertGenerationJob) estão desligados em
 * produção desde jul/2026 (app.alerts.generation-enabled=false), por isso não
 * são prometidos aqui. Se um tipo de oportunidade entrar ou sair, atualize a lista.
 */
const DETECTORS = [
  'Dinheiro parado em estoque',
  'Hora de comprar antes de faltar',
  'Produtos que puxam clientes para a loja',
  'Promoções que dão resultado',
  'Vendas fora do normal',
  'Preço acima do praticado no mercado',
  'Combos de produtos que vendem juntos',
];

type ExampleAlert = {
  /** Foto recortada do produto; sem foto, entra o ícone de alta. */
  photo?: string;
  label: string;
  time: string;
  title: string;
  hint: string;
};

const EXAMPLES: ExampleAlert[] = [
  {
    photo: '/landing/refrigerante-isolado.webp',
    label: 'Vendas',
    time: 'hoje',
    title: 'Refrigerante cola 2L com venda 18% abaixo da média',
    hint: 'Rever preço ou reforçar exposição.',
  },
  {
    photo: '/landing/mucarela-isolado.webp',
    label: 'Estoque',
    time: 'hoje',
    title: 'Queijo muçarela com estoque baixo',
    hint: 'Estoque atual para 3 dias. Considerar reposição.',
  },
  {
    label: 'Oportunidade',
    time: 'ontem',
    title: 'Cerveja lata 350 ml com aumento de 32% nas vendas',
    hint: 'Considerar reposição antecipada.',
  },
];

const Alerts: React.FC = () => (
  <section className="py-14 sm:py-24" style={{ background: LANDING.mint }} aria-labelledby="alertas-titulo">
    <Container>
      <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="min-w-0">
          <SectionBadge>Oportunidades do dia</SectionBadge>
          <h2 id="alertas-titulo" className={`mt-4 ${H2_CLASS}`} style={{ color: LANDING.pine }}>
            Todo dia uma lista. Dados reais. Ação imediata.
          </h2>
          <p className="mt-5 max-w-xl text-base leading-relaxed sm:text-lg" style={{ color: LANDING.muted }}>
            Toda madrugada o MercadoFlow analisa as vendas do seu PDV e monta a lista do que fazer hoje: o que comprar,
            o que promover e onde há dinheiro parado.
          </p>
          <ul className="m-0 mt-8 grid list-none gap-x-6 gap-y-3.5 p-0 sm:grid-cols-2">
            {DETECTORS.map((d) => (
              <li key={d} className="flex items-start gap-3 text-[15px] font-semibold leading-snug" style={{ color: LANDING.pine }}>
                <Check className="h-5 w-5 shrink-0" style={{ color: LANDING.action }} strokeWidth={3} aria-hidden="true" />
                <span>{d}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          <p className="mb-3 text-sm font-semibold" style={{ color: LANDING.muted }}>
            Exemplos com dados fictícios
          </p>
          <ul className="m-0 list-none space-y-3 p-0 sm:space-y-4">
            {EXAMPLES.map(({ photo, label, time, title, hint }) => (
              <li key={title} className="flex items-center gap-4 rounded-[20px] bg-white p-4 sm:gap-6 sm:p-6">
                <div className="flex w-20 shrink-0 justify-center sm:w-32" aria-hidden="true">
                  {photo ? (
                    <img src={photo} alt="" width={360} height={190} loading="lazy" decoding="async" className="h-auto w-full" />
                  ) : (
                    <span className="flex h-16 w-16 items-center justify-center rounded-2xl sm:h-20 sm:w-20" style={{ background: LANDING.lime, color: LANDING.pine }}>
                      <TrendingUp className="h-8 w-8 sm:h-10 sm:w-10" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                    <span className="rounded-full px-2.5 py-0.5 font-bold" style={{ background: LANDING.mintStrong, color: LANDING.pine }}>
                      {label}
                    </span>
                    <span style={{ color: LANDING.muted }}>{time}</span>
                  </div>
                  <h3 className="mt-2 text-[15px] font-extrabold leading-snug sm:text-lg" style={{ color: LANDING.pine }}>{title}</h3>
                  <p className="mt-1 text-sm" style={{ color: LANDING.muted }}>
                    {hint}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Container>
  </section>
);

export default Alerts;
