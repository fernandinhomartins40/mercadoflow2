import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { BTN_PRIMARY, Container, LANDING, SectionTitle } from './theme';

/*
 * "Como funciona": três passos do PDV ao painel.
 * O passo 02 segue o fluxo real de ativação (ConnectCashierSteps): o programa do
 * caixa mostra um código de 8 letras e números e a pessoa digita esse código no site.
 */
const STEPS: Array<{ num: string; title: string; text: string; image: string }> = [
  {
    num: '01',
    title: 'Instale o agente',
    text: 'Baixe e instale o agente do MercadoFlow no computador do seu PDV, com Windows 10 ou 11. É rápido e seguro.',
    image: '/landing/icone-instalar.webp',
  },
  {
    num: '02',
    title: 'Conecte os dados',
    text: 'O programa mostra um código. Digite esse código no site e pronto: o agente passa a enviar os dados do seu PDV de forma automática e segura.',
    image: '/landing/icone-conectar.webp',
  },
  {
    num: '03',
    title: 'Acompanhe e decida',
    text: 'Acesse o painel e comece a tomar decisões de compra, preço e estoque com base em dados reais da sua loja.',
    image: '/landing/icone-prioridades.webp',
  },
];

const HowItWorks: React.FC = () => (
  <section id="como-funciona" className="scroll-mt-20 py-14 sm:py-24" style={{ background: LANDING.surface }}>
    <Container>
      <SectionTitle
        badge="Como funciona"
        title="Do PDV ao painel em 5 minutos."
        subtitle="Sem trocar de sistema. Sem TI. Sem complicação."
      />

      <ol className="m-0 mt-10 grid list-none gap-10 p-0 sm:mt-14 md:grid-cols-3 md:gap-8 lg:gap-16">
        {STEPS.map((step, i) => (
          <li key={step.num} className="relative">
            <div className="flex h-44 items-center justify-center rounded-[28px] lg:h-56" style={{ background: LANDING.mint }} aria-hidden="true">
              <img src={step.image} alt="" loading="lazy" decoding="async" className="h-28 w-auto lg:h-36" />
            </div>
            {i < STEPS.length - 1 && (
              <ArrowRight
                className="absolute -right-7 top-[76px] hidden h-6 w-6 md:block lg:-right-12 lg:top-24 lg:h-8 lg:w-8"
                style={{ color: LANDING.action }}
                aria-hidden="true"
              />
            )}
            <div className="mt-6 flex items-start gap-4">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-extrabold"
                style={{ background: LANDING.lime, color: LANDING.pine }}
                aria-hidden="true"
              >
                {step.num}
              </span>
              <div className="min-w-0 pt-1.5">
                <h3 className="text-xl font-extrabold" style={{ color: LANDING.pine }}>
                  <span className="sr-only">Passo {step.num}: </span>
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed" style={{ color: LANDING.muted }}>
                  {step.text}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>

      <Link to="/register" className={`${BTN_PRIMARY} mt-10 max-sm:w-full sm:mt-14`}>
        Começar grátis agora <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
      </Link>
    </Container>
  </section>
);

export default HowItWorks;
