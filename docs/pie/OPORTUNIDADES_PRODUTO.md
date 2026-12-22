# Oportunidades de produto — PIE

**Data:** 22/10/2026 (atualizado até `94cb791`) · **Público:** donos e equipes de supermercado (leigos), indústria/vendedores, superadmin. **Método:** ELIMINAR → JUNTAR → AUTOMATIZAR → ANTECIPAR → CRIAR (protocolo §4). As evidências são capturas Playwright do frontend local (API simulada ou fora do ar), comparações pixel a pixel e leitura de código. Detalhes: [lotes/produto-ux.md](lotes/produto-ux.md), `lotes/lote3-{caixa,cont,menu,css,land}.md` e [evidencias/](evidencias/).

**Limite:** nenhuma jornada foi executada de ponta a ponta com backend e banco, e o Bipaê não foi aberto num aparelho. "Feito" significa publicado, com typecheck e build em exit 0. Onde houve verificação visual, ela aparece na tabela.

## Feitas e publicadas

| ID | Etapa | O que mudou | Lote / commit | Verificação |
|---|---|---|---|---|
| PRD-01 | Eliminar | Mensagens técnicas ("Network Error", "timeout of 30000ms", exceções do Spring) viraram frases claras em `api.ts` | 1 (`8c434a2`) | capturas antes/depois |
| PRD-02/03 | Antecipar | Falha de rede não aparece mais como "nada a fazer": Decidir, encarte, pareamento, Planos, Produtos, Indústrias, Integrações e Conta mostram que não carregou e oferecem "Tentar de novo" | 1 e 2 | capturas antes/depois no lote 1; lote 2 só typecheck/build (sem Playwright) |
| PRD-06/07/08/10/11 | Antecipar / Eliminar | Botões por papel de equipe; linguagem simples ("caixa", "Tino", sem "tração"/"URL da API"); `h1` em login e cadastro; alvos de toque maiores; rotas públicas no 401 | 2 (`c8f1a14`) | typecheck/build |
| PRD-04 | Juntar | A Landing lê o catálogo real de planos (`GET /v1/plans`) em vez dos valores fixos que divergiam | 3 | typecheck/build |
| PRD-05 | Juntar | Ligar o caixa num fluxo só: 3 passos (baixar → abrir → digitar o código do programa) em todas as telas; a chave manual ficou em "Avançado" | 3 | typecheck/build |
| PRD-09 | Juntar | Contagem de estoque com os mesmos textos e estados na web e no Bipaê; na web, bipar com leitor USB e EAN fora da linha | 3 | typecheck/build |
| PRD-12 | Automatizar | O CSS do painel só carrega no painel: encarte 49 → 16 kB e Bipaê 50 → 19 kB em gzip | 3 | pixel a pixel idêntico em 390 e 1440 px |
| PRD-13 | Juntar | Menu de 14 para 9 itens; um cálculo só de ganho para Início, Decidir e a decisão; ganho maior que o faturamento aparece como "—" | 3 | typecheck/build, sem verificação visual |
| LGPD no produto | Criar | "Excluir minha conta" e "Baixar meus dados" no painel e no Bipaê; tela de aceite dos termos; pedido de cliente (LGPD) para dono/gerente; desistência em 7 dias em Minha assinatura | 3 e 4 | testes unitários do backend; typecheck/build |
| Landing | Eliminar | Redesenho no modelo aprovado (`ba35db3`): fala das oportunidades diárias, já que os alertas de hora em hora estão desligados em produção desde jul/2026. Também ficou responsiva de 320 a 1440 px (`94cb791`): em 320 px, a altura caiu de 10.697 para 9.555 px, sem rolagem horizontal. | pós-lote 4 | medição da página |
| Série diária | Antecipar | O gráfico de tendência ficava vazio porque a agregação falhava toda noite (PERF-03) | 1 | `sales_analytics` ainda por conferir em produção |

## Pendentes (priorizadas)

| Prioridade | Origem | Etapa | Problema | Impacto | Esforço |
|---|---|---|---|---|---|
| P1 | PERF-11 | Antecipar | Início e Comprar passavam de 30 s em 23/10. A causa no banco foi removida (`c952666`), mas falta medir as telas de novo. | Alto: são as telas do dia a dia | P (medir) |
| P2 | lote3-caixa | Antecipar | Só dono, gerente e ADMIN aprovam o código do caixa; os outros papéis só descobrem pelo erro do servidor | Médio | P |
| P2 | lote3-menu | Juntar | Fornecedores e Integrações são subitens ligados, não abas reais na mesma tela; o teto de ganho usa o faturamento da loja, não a venda do produto | Médio | M |
| P2 | lote3-land | Eliminar | Textos "14 dias grátis" na Landing contra `trial_days` (padrão 7). Não foi conferido se o redesenho `ba35db3` resolveu. | Médio: promessa comercial | P |
| P3 | lote3-cont | Juntar | A web tem um campo só de quantidade e o Bipaê separa prateleira e depósito; não há medida de qual canal é usado | Baixo | M |
| P3 | lote3-caixa | Eliminar | O programa do caixa ainda mostra "PDV" e "API Key"; `ConnectionStatus` diz "Instalar o agente" | Baixo | P |
| P3 | lote4-priv | Antecipar | A tela "Pedido de cliente (LGPD)" só está nas Configurações, não no menu | Baixo | P |
| P3 | lote3-css | Automatizar | Utilitários do Tailwind (64 kB) ainda são comuns a todas as rotas; ~40 kB a cortar no encarte e no Bipaê | Médio no 4G | M |

## Hipóteses a validar com usuários
- Se o dono entende "Tino" como o assistente sem explicação adicional.
- Se a fila "Decidir" com até 3 passos por decisão cobre a tarefa diária. Os eventos de ativação já existem em `ProductEventService`.
- Se o menu de 9 itens, com subitens, é encontrado sem ajuda (falta teste com usuário e com dados reais).
- Se a tela de aceite que aparece para todos os usuários no primeiro acesso depois do deploy gera chamados no suporte.
