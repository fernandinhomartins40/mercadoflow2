import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BTN_LIME, Container, SectionBadge } from './theme';

const IndustryBanner: React.FC = () => (
  <section aria-labelledby="industria-titulo" className="pt-12 sm:pt-20">
    <Container>
      <div
        className="grid items-center gap-2 overflow-hidden rounded-[20px] px-5 pb-8 pt-6 sm:rounded-[28px] sm:px-10 sm:py-10 md:grid-cols-[1.5fr_1fr] md:gap-10 lg:px-14"
        style={{ background: 'radial-gradient(60% 110% at 84% 30%, #2f7d12 0%, #07492a 45%, #002117 100%)' }}
      >
        {/* Símbolo de vidro da marca, com a luz verde da arte de campanha. */}
        <img
          src="/landing/marca-3d.webp"
          width={760}
          height={466}
          alt=""
          loading="lazy"
          decoding="async"
          className="mx-auto h-auto w-40 md:order-2 md:w-full md:max-w-[320px]"
        />
        <div className="min-w-0">
          <SectionBadge tone="lime">Para indústria</SectionBadge>
          <h2 id="industria-titulo" className="mt-4 max-w-xl text-balance text-2xl font-extrabold leading-tight text-white sm:text-4xl">
            É fabricante? Veja o giro real dos seus produtos na gôndola.
          </h2>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed sm:text-lg" style={{ color: '#d6f7e0' }}>
            Acompanhe o desempenho dos seus produtos no varejo e identifique oportunidades de sell-out com dados
            reais do PDV, anônimos e sem identificar nenhuma loja.
          </p>
          <Link to="/para-industria" className={`${BTN_LIME} mt-7 max-sm:w-full max-sm:px-4 max-sm:text-[15px]`}>
            Conhecer MercadoFlow Indústria <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
          </Link>
        </div>
      </div>
    </Container>
  </section>
);

export default IndustryBanner;
