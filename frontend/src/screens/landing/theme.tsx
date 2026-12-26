import React from 'react';

/**
 * Base visual da Landing (redesenho de 26/12/2026, a partir do kit da marca nova
 * em /Mercadoflow). Pinho para textos e fundos escuros, verde de ação nos botões
 * e esmeralda, menta e lima da própria logo nos destaques.
 */
export const LANDING = {
  pine: '#004831',
  pineDeep: '#002f25',
  emerald: '#00b96a',
  /** Verde de botões e textos pequenos: 5,6:1 com branco. */
  action: '#007741',
  /** Verde mais vivo, só para títulos grandes (4:1 sobre a menta). */
  vivid: '#008a48',
  mint: '#ecfff1',
  mintStrong: '#d6f7e0',
  lime: '#d5ff65',
  text: '#24483a',
  muted: '#4b6b5e',
  line: '#d9e8df',
  surface: '#ffffff',
} as const;

/** Fonte da landing: troca as variáveis só dentro da página, sem mexer no painel. */
export const LANDING_FONT = {
  '--font-sans': '"Manrope", "Inter", -apple-system, "Segoe UI", sans-serif',
  '--font-display': '"Manrope", "Inter", -apple-system, "Segoe UI", sans-serif',
  fontFamily: 'var(--font-sans)',
} as React.CSSProperties;

/** Botões em pílula. A cor de foco muda conforme o fundo. */
const BTN =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-7 text-center text-base font-bold no-underline transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
export const BTN_PRIMARY = `${BTN} bg-[#007741] text-white hover:bg-[#004831] focus-visible:outline-[#007741]`;
export const BTN_OUTLINE = `${BTN} border-[1.5px] border-[#007741] bg-white text-[#004831] hover:bg-[#ecfff1] focus-visible:outline-[#007741]`;
export const BTN_LIME = `${BTN} bg-[#d5ff65] text-[#004831] hover:bg-white focus-visible:outline-[#d5ff65]`;
export const BTN_PINE = `${BTN} bg-[#004831] text-white hover:bg-[#002f25] focus-visible:outline-[#004831]`;

/** Largura e respiro laterais de todas as seções. */
export const Container: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-10 ${className}`}>{children}</div>
);

/** Etiqueta curta acima dos títulos ("Funcionalidades", "Planos"...). */
export const SectionBadge: React.FC<{ children: React.ReactNode; tone?: 'mint' | 'lime' | 'pine' }> = ({ children, tone = 'mint' }) => (
  <span
    className="inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-bold leading-none"
    style={{
      background: { mint: LANDING.mintStrong, lime: LANDING.lime, pine: LANDING.pine }[tone],
      color: tone === 'pine' ? '#ffffff' : LANDING.pine,
    }}
  >
    {children}
  </span>
);

/** Tamanho único dos títulos de seção. */
export const H2_CLASS = 'text-balance text-[2rem] font-extrabold leading-[1.08] sm:text-[2.6rem] lg:text-5xl';

/** Título e subtítulo de seção, sempre alinhados à esquerda. */
export const SectionTitle: React.FC<{ badge: React.ReactNode; title: React.ReactNode; subtitle: React.ReactNode }> = ({
  badge,
  title,
  subtitle,
}) => (
  <div className="max-w-3xl">
    <SectionBadge>{badge}</SectionBadge>
    <h2 className={`mt-4 ${H2_CLASS}`} style={{ color: LANDING.pine }}>
      {title}
    </h2>
    <p className="mt-4 max-w-2xl text-base leading-relaxed sm:text-lg" style={{ color: LANDING.muted }}>
      {subtitle}
    </p>
  </div>
);
