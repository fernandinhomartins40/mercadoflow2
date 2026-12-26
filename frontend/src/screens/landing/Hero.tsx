import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CreditCard, Database, Monitor, Play } from 'lucide-react';
import { BTN_OUTLINE, BTN_PRIMARY, Container, LANDING, SectionBadge } from './theme';
import { scrollToSection } from './Header';

const TRUST = [
  { icon: Monitor, label: 'Sem trocar de sistema' },
  { icon: CreditCard, label: 'Sem cartão de crédito' },
  { icon: Database, label: 'Sem ERP' },
];

/** Aviso de exemplo sobre a foto (mesmo alerta fictício do painel de demonstração). */
const PhotoNotice: React.FC = () => (
  <div
    className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-2xl bg-white p-3 sm:inset-x-6 sm:bottom-6 sm:gap-4 sm:p-4"
    style={{ boxShadow: '0 16px 40px -12px rgba(0,47,37,0.45)' }}
  >
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl sm:h-14 sm:w-14" style={{ background: LANDING.lime }} aria-hidden>
      <img src="/landing/icone-queijo.webp" alt="" width={160} height={160} className="h-9 w-9 sm:h-11 sm:w-11" />
    </span>
    <div className="min-w-0 flex-1">
      <p className="text-[15px] font-extrabold leading-tight sm:text-lg" style={{ color: LANDING.pine }}>Queijo muçarela</p>
      <p className="mt-0.5 text-[13px] sm:text-[15px]" style={{ color: LANDING.text }}>Estoque atual para 3 dias.</p>
    </div>
    <span className="shrink-0 self-start rounded-full px-2.5 py-1 text-xs font-bold" style={{ background: LANDING.mintStrong, color: LANDING.pine }}>
      Exemplo
    </span>
  </div>
);

const Hero: React.FC = () => (
  <section
    id="inicio"
    aria-labelledby="hero-titulo"
    className="pb-12 pt-6 sm:pt-8 lg:pb-16"
    style={{ background: 'linear-gradient(180deg, #f3fff6 0%, #ddfbe6 100%)' }}
  >
    <Container>
      <div className="grid items-center gap-9 lg:grid-cols-[1fr_1.12fr] lg:gap-12">
        <div className="min-w-0">
          <SectionBadge>Dados do seu PDV em decisões reais</SectionBadge>

          <h1
            id="hero-titulo"
            className="mt-5 text-balance text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl lg:text-[3.4rem] xl:text-[4.25rem]"
            style={{ color: LANDING.pine, letterSpacing: '-0.045em' }}
          >
            Inteligência de verdade <span style={{ color: LANDING.vivid }}>para o seu supermercado</span>
          </h1>

          <p className="mt-6 max-w-md text-lg leading-relaxed xl:text-xl" style={{ color: LANDING.text }}>
            Transforme dados do seu PDV em decisões de compra, preço e estoque.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link to="/register" className={`${BTN_PRIMARY} whitespace-nowrap`}>
              Começar grátis <ArrowUpRight className="h-5 w-5" aria-hidden />
            </Link>
            <a href="#como-funciona" onClick={(e) => scrollToSection(e, '#como-funciona')} className={`${BTN_OUTLINE} whitespace-nowrap`}>
              <Play className="h-4 w-4 fill-current" aria-hidden />
              Ver como funciona
            </a>
          </div>

          <ul className="m-0 mt-7 flex list-none flex-wrap gap-x-6 gap-y-2.5 p-0">
            {TRUST.map((t) => (
              <li key={t.label} className="flex items-center gap-2 text-sm font-semibold" style={{ color: LANDING.text }}>
                <t.icon className="h-[18px] w-[18px] shrink-0" style={{ color: LANDING.action }} aria-hidden />
                {t.label}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative min-w-0 overflow-hidden rounded-[20px] sm:rounded-[28px]">
          <img
            src="/landing/gerente.webp"
            srcSet="/landing/gerente-640.webp 640w, /landing/gerente.webp 1200w"
            sizes="(min-width: 1024px) 52vw, 100vw"
            width={1200}
            height={1200}
            alt="Gerente de supermercado com um tablet na mão, conferindo a gôndola de queijos e laticínios"
           
            className="aspect-square w-full object-cover object-top sm:aspect-[4/3] lg:aspect-[1/1] xl:aspect-[8/7]"
          />
          <PhotoNotice />
        </div>
      </div>
    </Container>
  </section>
);

export default Hero;
