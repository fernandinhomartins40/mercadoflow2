import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { BTN_PINE, Container, H2_CLASS, LANDING, SectionBadge } from './theme';

/** Chamado final em faixa lima, antes do rodapé. */
const FinalCta: React.FC = () => (
  <section className="py-14 sm:py-20" style={{ background: LANDING.lime }} aria-labelledby="cta-final-titulo">
    <Container>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-16">
        <div className="min-w-0 max-w-3xl">
          <SectionBadge tone="pine">Vamos juntos</SectionBadge>
          <h2 id="cta-final-titulo" className={`mt-4 ${H2_CLASS}`} style={{ color: LANDING.pine }}>
            Pronto para decidir com dados, não com achismo?
          </h2>
          <p className="mt-4 max-w-xl text-base sm:text-lg" style={{ color: LANDING.pine }}>
            Transforme os dados do seu PDV em decisões de compra, preço e estoque.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Link to="/register" className={BTN_PINE}>
            Começar grátis agora <ArrowUpRight className="h-5 w-5" aria-hidden />
          </Link>
          <a
            href="#como-funciona"
            className="inline-flex min-h-[48px] items-center justify-center rounded-full border-[1.5px] border-[#004831] px-7 text-base font-bold text-[#004831] no-underline transition-colors hover:bg-white/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#004831]"
          >
            Ver como funciona
          </a>
        </div>
      </div>
    </Container>
  </section>
);

export default FinalCta;
