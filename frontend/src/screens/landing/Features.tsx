import React from 'react';
import {
  BarChart3,
  Bell,
  LineChart,
  Map,
  Package,
  ShoppingCart,
  Tag,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Container, LANDING, SectionTitle } from './theme';

type Feature = {
  icon: LucideIcon;
  title: string;
  text: string;
  /** Versão curta, para os cards de 2 colunas do celular. */
  short: string;
};

// Textos alinhados ao que o produto faz hoje (ver Landing.tsx antiga e o
// backend): painel com indicadores do dia, HealthScore e giro no catálogo,
// sugestão de reposição, alertas automáticos, comparação antes/durante/depois
// das campanhas, análise de cesta (produtos levados juntos), previsão por
// produto e mapa visual da loja.
const FEATURES: Feature[] = [
  {
    icon: BarChart3,
    title: 'Painel de caixa',
    short: 'Indicadores do dia em tempo real.',
    text: 'Faturamento, ticket médio, transações e principais indicadores do dia, atualizados com as vendas do seu PDV.',
  },
  {
    icon: Package,
    title: 'Catálogo inteligente',
    short: 'Saúde e giro de cada produto.',
    text: 'Nota de saúde de 0 a 100 e giro de cada produto: veja quais crescem, quais estabilizam e quais estão sumindo.',
  },
  {
    icon: ShoppingCart,
    title: 'Pedidos inteligentes',
    short: 'Sugestão de reposição.',
    text: 'Sugestões de reposição com base no histórico de vendas e na demanda real da sua loja, já em unidades por embalagem.',
  },
  {
    icon: Bell,
    title: 'Avisos do dia',
    short: 'O que pede atenção hoje.',
    text: 'Todo dia, a lista do que pede atenção: hora de comprar, vendas fora do normal, dinheiro parado e promoções que funcionam.',
  },
  {
    icon: Tag,
    title: 'Promoções com resultado',
    short: 'Antes, durante e depois.',
    text: 'Compare as vendas antes, durante e depois de cada campanha e saiba se a promoção trouxe volume ou só tirou margem.',
  },
  {
    icon: Users,
    title: 'Conheça seus clientes',
    short: 'O que levam juntos.',
    text: 'Descubra quais produtos seus clientes levam juntos na mesma compra e monte combos e exposições com dados reais.',
  },
  {
    icon: LineChart,
    title: 'Previsão de demanda',
    short: 'Prepare o estoque.',
    text: 'Previsão de vendas por produto com a direção da tendência, para preparar o estoque antes do pico e evitar ruptura.',
  },
  {
    icon: Map,
    title: 'Mapa da loja',
    short: 'Desempenho por setor.',
    text: 'Monte o layout visual da sua loja, veja os setores de alto e baixo desempenho e reorganize melhor o seu espaço.',
  },
];

const Features: React.FC = () => (
  <section id="funcionalidades" className="scroll-mt-20 py-14 sm:py-24" style={{ background: LANDING.surface }}>
    <Container>
      <SectionTitle
        badge="Funcionalidades"
        title="Seu supermercado. Decisões mais claras."
        subtitle="Tudo o que você precisa para comprar, precificar e gerir o seu estoque com base em dados reais do seu PDV."
      />

      {/* Celular: 2 colunas com texto curto. Tablet: 2 colunas com o texto todo. Computador: 4 × 2. */}
      <ul className="m-0 mt-10 grid list-none grid-cols-2 gap-x-5 gap-y-8 p-0 sm:mt-14 sm:gap-x-10 sm:gap-y-12 lg:grid-cols-4">
        {FEATURES.map(({ icon: Icon, title, text, short }) => (
          <li key={title} className="min-w-0">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-2xl sm:h-16 sm:w-16"
              style={{ background: LANDING.mint, color: LANDING.pine }}
              aria-hidden="true"
            >
              <Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2} />
            </span>
            <h3 className="mt-4 text-base font-extrabold leading-snug sm:text-xl" style={{ color: LANDING.pine }}>
              {title}
            </h3>
            <p className="mt-1 text-sm leading-snug sm:hidden" style={{ color: LANDING.muted }}>
              {short}
            </p>
            <p className="mt-2 hidden text-[15px] leading-relaxed sm:block" style={{ color: LANDING.muted }}>
              {text}
            </p>
          </li>
        ))}
      </ul>
    </Container>
  </section>
);

export default Features;
