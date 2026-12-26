import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  ChevronDown,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Container, H2_CLASS, LANDING } from './theme';

// Painel de demonstração: todos os números abaixo são fictícios.

const KPIS: { label: string; value: string; change: string; icon: LucideIcon }[] = [
  { label: 'Faturamento', value: 'R$ 24.380', change: '+12%', icon: ShoppingCart },
  { label: 'Lucro', value: 'R$ 4.870', change: '+8%', icon: Wallet },
  { label: 'Transações', value: '279', change: '+5%', icon: Receipt },
];

/** Faturamento diário em milhares de reais, escala de 0 a 8 mil. */
const DAYS: { day: string; value: number }[] = [
  { day: 'Seg', value: 3.1 },
  { day: 'Ter', value: 4.3 },
  { day: 'Qua', value: 4.6 },
  { day: 'Qui', value: 4.9 },
  { day: 'Sex', value: 7.2 },
  { day: 'Sáb', value: 3.9 },
  { day: 'Dom', value: 3.6 },
];
const CHART_MAX = 8;

const ALERTS: { icon: LucideIcon; photo?: string; title: string; hint: string; when: string }[] = [
  {
    icon: TrendingDown,
    photo: '/landing/refrigerante.webp',
    title: 'Refrigerante cola 2L com venda 18% abaixo da média',
    hint: 'Rever preço ou reforçar exposição.',
    when: 'há 2h',
  },
  {
    icon: AlertTriangle,
    photo: '/landing/mucarela.webp',
    title: 'Queijo muçarela com estoque baixo',
    hint: 'Estoque atual para 3 dias.',
    when: 'há 5h',
  },
  {
    icon: TrendingUp,
    title: 'Cerveja lata 350 ml com aumento de 32% nas vendas',
    hint: 'Considerar reposição antecipada.',
    when: 'há 1 dia',
  },
];

const SIDEBAR: { icon: LucideIcon; label: string }[] = [
  { icon: LayoutDashboard, label: 'Início' },
  { icon: Bell, label: 'Prioridades' },
  { icon: Package, label: 'Produtos' },
  { icon: ShoppingCart, label: 'Vendas' },
  { icon: BarChart3, label: 'Relatórios' },
  { icon: Settings, label: 'Configurações' },
];

/** Pontos do gráfico num quadro de 100 × 100 (cada dia no centro da sua coluna). */
const POINTS = DAYS.map((d, i) => ({ x: ((i + 0.5) / DAYS.length) * 100, y: 100 - (d.value / CHART_MAX) * 100 }));
const LINE = POINTS.reduce((path, p, i) => {
  if (i === 0) return `M${p.x},${p.y}`;
  const prev = POINTS[i - 1];
  const mid = (prev.x + p.x) / 2;
  return `${path} C${mid},${prev.y} ${mid},${p.y} ${p.x},${p.y}`;
}, '');
const FIRST = POINTS[0];
const LAST = POINTS[POINTS.length - 1];

const SalesChart: React.FC = () => (
  <div
    role="img"
    aria-label={`Gráfico fictício de faturamento diário: ${DAYS.map((d) => `${d.day} ${d.value.toLocaleString('pt-BR')} mil`).join(', ')}.`}
    className="mt-4 flex gap-3"
  >
    <div aria-hidden className="-my-1.5 flex h-[140px] flex-col justify-between text-right text-[11px] leading-none" style={{ color: LANDING.muted }}>
      {['8 mil', '6 mil', '4 mil', '2 mil', '0'].map((t) => (
        <span key={t}>{t}</span>
      ))}
    </div>
    <div aria-hidden className="min-w-0 flex-1">
      <div className="relative h-32">
        <div className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className="block h-px w-full" style={{ background: '#e8f1ec' }} />
          ))}
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" focusable="false">
          <defs>
            <linearGradient id="landing-curva" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={LANDING.emerald} stopOpacity="0.32" />
              <stop offset="1" stopColor={LANDING.emerald} stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <path d={`${LINE} L${LAST.x},100 L${FIRST.x},100 Z`} fill="url(#landing-curva)" />
          <path d={LINE} fill="none" stroke={LANDING.vivid} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
          style={{ left: `${LAST.x}%`, top: `${LAST.y}%`, background: LANDING.vivid }}
        />
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-xs" style={{ color: LANDING.muted }}>
        {DAYS.map((d) => (
          <span key={d.day}>{d.day}</span>
        ))}
      </div>
    </div>
  </div>
);

const BOX = { border: `1px solid ${LANDING.line}` };

const DemoDashboard: React.FC = () => (
  <figure
    className="relative m-0 flex w-full overflow-hidden rounded-[20px] bg-white sm:rounded-[28px]"
    style={{ boxShadow: '0 40px 80px -30px rgba(0,30,20,0.6)' }}
  >
    <div aria-hidden className="hidden w-60 shrink-0 flex-col gap-1 p-5 lg:flex" style={{ background: '#f6faf7' }}>
      <img src="/marca/logo-principal.webp" alt="" width={660} height={108} className="mb-5 ml-2 mt-2 h-auto w-40" />
      {SIDEBAR.map(({ icon: Icon, label }, i) => (
        <span
          key={label}
          className="flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold"
          style={{ background: i === 0 ? LANDING.lime : undefined, color: LANDING.pine }}
        >
          <Icon className="h-[18px] w-[18px]" />
          {label}
        </span>
      ))}
    </div>

    <div className="min-w-0 flex-1 p-4 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm" style={{ color: LANDING.muted }}>
          <span className="block text-xl font-extrabold tracking-tight sm:text-2xl" style={{ color: LANDING.pine }}>Demonstração</span>
          Dados de exemplo
        </p>
        <span className="rounded-full px-3 py-1.5 text-xs font-bold" style={{ background: LANDING.lime, color: LANDING.pine }}>
          Exemplo ilustrativo
        </span>
      </div>

      {/* Celular: os três indicadores viram linhas; do tablet em diante, colunas. */}
      <div className="mt-5 grid gap-2.5 sm:grid-cols-3 sm:gap-4">
        {KPIS.map(({ label, value, change, icon: Icon }) => (
          <div key={label} className="flex min-w-0 items-center gap-3.5 rounded-2xl p-3 sm:items-start sm:p-4" style={BOX}>
            <span
              aria-hidden
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:hidden xl:flex"
              style={{ background: LANDING.mint, color: LANDING.pine }}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-medium" style={{ color: LANDING.muted }}>{label}</p>
              <p className="whitespace-nowrap text-xl font-extrabold tabular-nums tracking-tight lg:text-2xl" style={{ color: LANDING.pine }}>
                {value}
              </p>
              <p className="mt-0.5 text-[13px] font-bold" style={{ color: LANDING.action }}>
                {change}
                <span className="font-normal" style={{ color: LANDING.muted }}> vs. período anterior</span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-2xl p-4 sm:p-5" style={BOX}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-extrabold sm:text-lg" style={{ color: LANDING.pine }}>Faturamento diário</p>
          <span className="inline-flex items-center gap-1 text-[13px]" style={{ color: LANDING.muted }}>
            Últimos 7 dias <ChevronDown className="h-4 w-4" aria-hidden />
          </span>
        </div>
        <SalesChart />
      </div>

      <div className="mt-6 flex items-baseline justify-between gap-2">
        <p className="text-base font-extrabold sm:text-lg" style={{ color: LANDING.pine }}>Alertas e oportunidades</p>
        <span className="text-[13px] font-semibold" style={{ color: LANDING.muted }}>Ver todos</span>
      </div>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
        {ALERTS.map(({ icon: Icon, photo, title, hint, when }) => (
          <li key={title} className="flex items-center gap-3 rounded-2xl p-2.5 sm:gap-5 sm:pr-5" style={BOX}>
            {photo ? (
              <img src={photo} alt="" width={320} height={156} loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover sm:w-32" />
            ) : (
              <span
                aria-hidden
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl sm:w-32"
                style={{ background: LANDING.mintStrong, color: LANDING.pine }}
              >
                <Icon className="h-7 w-7" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-snug sm:text-base" style={{ color: LANDING.pine }}>{title}</p>
              <p className="mt-0.5 text-[13px] leading-snug sm:text-sm" style={{ color: LANDING.muted }}>{hint}</p>
            </div>
            <span className="shrink-0 self-start pt-0.5 text-xs sm:self-center sm:pt-0 sm:text-[13px]" style={{ color: LANDING.muted }}>{when}</span>
          </li>
        ))}
      </ul>
    </div>
    <figcaption className="sr-only">
      Exemplo do painel do MercadoFlow com dados fictícios, apenas para demonstração.
    </figcaption>
  </figure>
);

/** Painel de demonstração sobre o "m" de vidro da marca. */
const Priorities: React.FC = () => (
  <section
    aria-labelledby="prioridades-titulo"
    className="relative overflow-hidden pb-12 pt-14 sm:pb-20 sm:pt-20"
    style={{ background: 'linear-gradient(165deg, #01492a 0%, #015d35 45%, #01ae4e 100%)' }}
  >
    {/* O símbolo já faz parte da imagem; ela some embaixo para emendar com o degradê. */}
    <div
      aria-hidden
      className="absolute -right-28 left-0 top-0 h-[300px] bg-cover bg-right-top bg-no-repeat sm:-right-24 sm:h-[500px] lg:right-0 lg:h-[840px]"
      style={{
        backgroundImage: 'url(/landing/prioridades.webp)',
        maskImage: 'linear-gradient(180deg, #000 55%, transparent)',
        WebkitMaskImage: 'linear-gradient(180deg, #000 55%, transparent)',
      }}
    />
    <Container className="relative">
      <h2 id="prioridades-titulo" className={`mb-8 text-white sm:mb-12 ${H2_CLASS}`}>Prioridades do dia</h2>
      <DemoDashboard />
    </Container>
  </section>
);

export default Priorities;
