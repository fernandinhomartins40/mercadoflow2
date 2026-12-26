import React from 'react';
import { BarChart3, Check, Percent, Receipt, ShoppingCart } from 'lucide-react';
import { Container, H2_CLASS, LANDING, SectionBadge } from './theme';

const BENEFITS = [
  'Funciona com o seu PDV atual',
  'Instalação rápida e sem complicação',
  'Interface simples e fácil de usar',
  'Suporte em português',
  'Desenvolvido para a realidade do varejo brasileiro',
];

/* Números de demonstração (fictícios), apresentados como exemplo de tela. */
const KPIS: Array<{
  label: string;
  value: string;
  delta: string;
  icon: React.ElementType;
  /** Pontos do mini gráfico (0 a 10), também fictícios. */
  trend: number[];
}> = [
  { label: 'Faturamento do dia', value: 'R$ 24.380', delta: '+12%', icon: BarChart3, trend: [3, 4, 3.5, 5, 4.5, 6, 7.5] },
  { label: 'Transações', value: '279', delta: '+5%', icon: ShoppingCart, trend: [4, 3.5, 5, 4, 5.5, 5, 6.5] },
  { label: 'Lucro', value: 'R$ 5.120', delta: '+8%', icon: Percent, trend: [2.5, 3.5, 3, 4.5, 4, 5.5, 6] },
  { label: 'Ticket médio', value: 'R$ 87,40', delta: '+3%', icon: Receipt, trend: [5, 4.5, 5.5, 5, 6, 5.5, 6.5] },
];

/** Mini gráfico de linha feito em SVG, só decoração (os números estão no texto). */
const Sparkline: React.FC<{ points: number[] }> = ({ points }) => {
  const step = 60 / (points.length - 1);
  const coords = points.map((v, i) => `${(i * step).toFixed(1)},${(26 - v * 2.4).toFixed(1)}`).join(' ');
  return (
    <svg aria-hidden focusable="false" viewBox="-1 0 62 28" className="hidden h-9 w-20 sm:block">
      <polyline points={coords} fill="none" stroke={LANDING.emerald} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

const WhyUs: React.FC = () => (
  <section id="por-que-mercadoflow" className="scroll-mt-20 pb-14 sm:pb-24" style={{ background: LANDING.surface }}>
    <Container>
      <div className="grid items-center gap-10 rounded-[20px] px-5 py-10 sm:rounded-[28px] sm:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14" style={{ background: LANDING.mint }}>
        <div className="min-w-0">
          <SectionBadge>Por que MercadoFlow</SectionBadge>
          <h2 className={`mt-4 ${H2_CLASS}`} style={{ color: LANDING.pine }}>
            Feito para o supermercadista brasileiro
          </h2>
          <p className="mt-5 text-base leading-relaxed sm:text-lg" style={{ color: LANDING.muted }}>
            Uma solução simples e prática, que entende a realidade do varejo alimentar no Brasil e transforma os dados
            do seu PDV em decisões do dia a dia.
          </p>
          <ul className="m-0 mt-7 flex list-none flex-col gap-3.5 p-0">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-3 text-[15px] font-semibold leading-snug" style={{ color: LANDING.pine }}>
                <Check className="h-5 w-5 shrink-0" style={{ color: LANDING.action }} strokeWidth={3} aria-hidden="true" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        <figure className="m-0 min-w-0">
          {/* Um quadro só, com as divisórias aparecendo pelo vão de 1 px entre as células. */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px]" style={{ background: LANDING.line }}>
            {KPIS.map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="min-w-0 bg-white p-4 sm:p-7">
                  <div className="flex items-center justify-between" aria-hidden="true">
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7" style={{ color: LANDING.pine }} />
                    <Sparkline points={k.trend} />
                  </div>
                  <h3 className="mt-5 text-[13px] font-medium sm:text-sm" style={{ color: LANDING.muted, letterSpacing: 0 }}>{k.label}</h3>
                  <p className="mt-1 whitespace-nowrap text-xl font-extrabold tracking-tight sm:text-3xl" style={{ color: LANDING.pine }}>
                    {k.value}
                  </p>
                  <p className="mt-1.5 text-xs font-bold leading-snug sm:text-[13px]" style={{ color: LANDING.action }}>
                    {k.delta} <span className="font-normal" style={{ color: LANDING.muted }}>vs. período anterior</span>
                  </p>
                </div>
              );
            })}
          </div>
          <figcaption className="mt-4 text-sm" style={{ color: LANDING.muted }}>
            Exemplo com dados fictícios
          </figcaption>
        </figure>
      </div>
    </Container>
  </section>
);

export default WhyUs;
