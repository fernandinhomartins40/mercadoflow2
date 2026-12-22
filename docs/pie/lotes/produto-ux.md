# Lote PIE — Produto e UX (frontend do lojista)

22/10/2026 · Protocolo: `PROTOCOLO_UNIVERSAL_AUDITORIA_INTEGRAL_PIE.md` (§1, §3, §4, §8).
Escopo: `frontend/` (React 18 + Vite 7 + Tailwind 4). Sem acesso à VPS e sem login em produção.
Executado **localmente, sem backend**: as chamadas `/api` foram abortadas (servidor fora) ou respondidas por
*fixtures* declaradas **só no script de teste** (`page.route`). A aplicação não recebeu nenhum mock.

Base das auditorias anteriores: `docs/AUDITORIA-PAINEL-LEIGO.md` (20/10), `docs/AUDITORIA-EXPERIENCIA-E-PLANO.md` (07/10),
`docs/PROPOSTA-PAINEL-3-PASSOS.md`. Boa parte da auditoria de 20/10 entrou no commit `0bda3f9` (menu com nomes no
celular, "Menu" no lugar de "Mapa", faixa vermelha do agente parado, Início em blocos, "⋯" para remover/excluir,
planta abrindo no mapa de calor, programa do caixa em 3 passos). Este lote não repete esses itens; ele confere o que
ainda vale e acrescenta o que foi reproduzido agora.

---

## (a) Typecheck e build

| Momento | Comando | Resultado |
|---|---|---|
| Antes das correções | `cd frontend && npm run typecheck` | **exit 0**, sem erros |
| Antes das correções | `npm run build` (`tsc --noEmit && vite build`) | **exit 0**, 2.652 módulos, 1 min 4 s |
| Depois das correções | `npm run typecheck` | **exit 0** |
| Depois das correções | `npm run build` | **exit 0**, 2.652 módulos, 18,7 s |

`node_modules` já estava completo (não foi preciso `npm ci`). Não há suíte de testes no frontend.

Bundles (build final): `dist/` = 4,3 MB; `dist/assets` = 3,1 MB; 223 arquivos em `assets/`.

| Arquivo | Tamanho | gzip |
|---|---|---|
| `ComposedChart-*.js` (recharts) | 382,69 kB | 111,41 kB |
| `index-*.js` (entrada) | 241,29 kB | 80,94 kB |
| `index-*.css` | 296,08 kB | 49,01 kB |
| `OfferDesigner-*.js` | 200,03 kB | 50,23 kB |
| `ConfereApp-*.js` (Bipaê) | 103,91 kB | 30,86 kB |
| `StoreMap-*.js` | 97,11 kB | 30,97 kB |
| `Decide-*.js` | 89,88 kB | 27,05 kB |

**Avisos:** nenhum. Nenhum chunk passou de 500 kB, então o Vite não emitiu o aviso de chunk grande. Todas as telas
são `lazy()` em `App.tsx`. Pontos de atenção (não são erro): o CSS global tem 296 kB (49 kB gzip) e vai para
todas as páginas, inclusive o encarte público e o Bipaê; o recharts (111 kB gzip) carrega na primeira tela com gráfico.

---

## (b) Rotas, papéis e jornadas

### Roteador e papéis (`frontend/src/App.tsx`)

| Guarda | Quem passa | Para onde manda os outros |
|---|---|---|
| `ProtectedRoute` (`/app/*`) | usuário de mercado | sem sessão → `/login`; `INDUSTRY_USER` → `/industria`; `SELLER_USER` → `/vendas`; equipe `CONFERENTE` → `/confere/` |
| `IndustryRoute` (`/industria/*`) | `INDUSTRY_USER` | `/app` |
| `SellerRoute` (`/vendas/*`) | `SELLER_USER` ou `INDUSTRY_USER` | `/app` |
| `SuperAdminProtectedRoute` (`/super-admin/*`) | `SUPER_ADMIN` (contexto próprio) | `/super-admin/login` |
| Públicas | todos | `/`, `/login`, `/register`, `/esqueci-senha`, `/redefinir-senha`, `/aceitar-convite`, `/para-industria`, `/download-agente`, `/parear-agente`, `/conectar`, `/encarte/:slug`, `/confere/*`, `/desenvolvedores` |

Papéis da equipe (`TeamRole`: DONO, GERENTE, COMPRADOR, CONFERENTE, FINANCEIRO, LEITURA): o frontend **só trata
CONFERENTE** (redireciona para o Bipaê). COMPRADOR, FINANCEIRO e LEITURA veem o mesmo menu do dono; a regra fica no
backend, que responde 403 com `userMessage` (o `api.ts` mostra essa frase). O menu esconde Equipe e "Vendedores e
campanhas" só por `role === 'MARKET_OWNER'` (`Layout.tsx:73`, `navigation.ts`). Não existe página pública de planos
própria: os planos públicos ficam na seção `#planos` da Landing, com preços fixos no código (ver PRD-04).

### Jornadas do lojista: tela → serviço → endpoint

Estados: **VERIFICADA** (executada com backend real), **IMPLEMENTADA NÃO VERIFICADA** (só leitura de código, ou só a
interface sem backend), **FALHA REPRODUZIDA**, **BLOQUEADA**. Como não houve backend, nenhuma jornada ponta a ponta
pôde ser VERIFICADA; o que foi executado foi a interface e os estados de erro.

| # | Jornada | Tela (rota) | Serviço / chamada | Endpoint backend (controller) | Estado | Evidência |
|---|---|---|---|---|---|---|
| 1 | Cadastro | `Register` (`/register`) | `authService.register` → depois `login` | `POST /api/v1/auth/register` (`AuthController`, `@Valid`), `GET /api/v1/plans` (`PublicPlanController`) | **FALHA REPRODUZIDA → corrigida** (erro de validação técnico e quebra de layout); fluxo feliz NÃO VERIFICADO | `antes-cadastro-validacao-m.png`, `depois-cadastro-validacao-m.png`, `antes-cadastro-api-fora-m.png` |
| 1b | Login | `Login` (`/login`) | `authService.login`, `/auth/me` | `POST /api/v1/auth/login`, `/login/2fa`, `GET /auth/me` | IMPLEMENTADA NÃO VERIFICADA (sem backend: erro claro "Não foi possível entrar agora") | `antes-login-api-fora-m.png`, `antes-login-502-m.png` |
| 2 | Pareamento do agente do caixa | `AgentPairing` (`/parear-agente?code=`) | `agentPairingService.getSession/approve`, login | `GET /api/v1/agent-pairing/session/*`, `POST /approve` (`AgentPairingController`) | **FALHA REPRODUZIDA → corrigida** (sem rede dizia "Código inválido ou expirado — Network Error") | `antes-parear-agente-m.png`, `depois-parear-agente-m.png` |
| 2b | Instalar o programa do caixa | `PublicAgentDownload` (`/download-agente`), `AgentDownload` (`/app/download-agente`), `PDVs` (`/app/pdvs`) | `api.get('/v1/downloads/agent-installer/info')`, `/v1/agent-keys`, `marketService.getPdvs` | `DownloadController`, `AgentApiKeyController`, `PDVController` | IMPLEMENTADA NÃO VERIFICADA; texto público corrigido (mandava a chave para "Configurações") | `antes-download-agente-m.png`, `depois-logado-rede-app_pdvs-m.png` |
| 3 | Painel / decisões | `Dashboard` (`/app`), `Decide` (`/app/decidir`) | `operationService`, `workingCapitalService`, `useDecisionQueue` (`getPendingRecommendations`, `copilotAgentsService.inbox`), `marketService.getOpportunities` | `GET /markets/{id}/analytics/operation`, `/opportunities` (`OpportunityController`), recomendações/inbox do Tino | **FALHA REPRODUZIDA → corrigida** (sem API, Decidir dizia "Nada para decidir agora"); Início mostra erro com "Tentar de novo" | `antes-logado-rede-app_decidir-m.png`, `depois-logado-rede-app_decidir-m.png`, `antes-logado-rede-app-m.png` |
| 4 | Compras / pedido ao fornecedor | `ShoppingList` (`/app/lista-compras`), `DigitalSuppliers` (`/app/compras-digitais`) | `marketService.createSupplierOrder/receiveSupplierOrder/...`, `commerceService` | `/markets/{id}/supplier-orders` (`SupplierOrderController`), `/markets/{id}/sellers`, `/offers` | Lista: **FALHA REPRODUZIDA → corrigida** ("Network Error" cru). Indústrias e distribuidores: **FALHA REPRODUZIDA, pendente** (fica em "Carregando…" para sempre sem API) | `antes-logado-rede-app_lista-compras-m.png`, `depois-logado-rede-app_compras-digitais-m.png` |
| 5 | Conferência de nota (Bipaê) | `ConfereApp` (`/confere/*`; app Android abre `mercadoflow.com/confere`) | `confereService` (`status`, `documents`, `orders`, `sync`) | `/markets/{id}/confere/*` (`ConfereController`), `/public/confere/*` | IMPLEMENTADA NÃO VERIFICADA (só a tela de entrada renderizou; sem backend não entra) | `antes-confere-m.png` |
| 6 | Contagem de estoque | `StockCount` (`/app/contar`) e Bipaê | `api.get .../stock-count/suggested`, `api.post .../stock-count`; Bipaê: `stock-count/lookup` | `StockCountController` | IMPLEMENTADA NÃO VERIFICADA; erro de carga claro ("Não foi possível carregar os produtos."); placeholder "0" trocado | `antes-logado-rede-app_contar-m.png` |
| 7 | Encartes / ofertas | `Promocoes` (`/app/promocoes`), `ArtStudio` (`/app/encartes`), `PublicEncarte` (`/encarte/:slug`) | `marketService.getCampaigns/...`, `artService.*`, `artService.publicCampaign` | `/markets/{id}/campaigns`, `ArtStudioController`, `GET /public/encartes/{slug}` (`PublicArtController`, 404 se não existe) | Encarte público: **VERIFICADA a renderização** com fixture 390/1440 px; **FALHA REPRODUZIDA → corrigida** (sem rede dizia "Estas ofertas não estão mais no ar"). Ofertas: "Network Error" → corrigido | `antes-encarte-ok-m.png`, `antes-encarte-api-fora-m.png`, `depois-encarte-api-fora-m.png`, `depois-encarte-404-m.png` |
| 8 | Assinatura / pagamento | `Plans` (`/app/planos`), `MySubscription` (`/app/assinatura`) | `subscriptionService.getPublicPlans/startCheckout/openPayment/startTrial`, `api.post .../subscription/cancel|pause|resume` | `GET /plans`, `POST /markets/{id}/billing/checkout`, `/billing/pay`, `/subscription/trial` (`BillingController`, `MySubscriptionController`) | Planos: **FALHA REPRODUZIDA → corrigida** (tela em branco sem explicação quando `/plans` falha). Fluxo de pagamento **não tocado e NÃO VERIFICADO** | `antes-logado-rede-app_planos-m.png`, `depois-logado-rede-app_planos-m.png` |
| 9 | Equipe / convites | `Team` (`/app/equipe`), `AcceptInvite` (`/aceitar-convite`) | `api` em `/markets/{id}/team` (invites, resend, members, transfer), `/public/invites/{token}` | `TeamController`, `PublicInviteController` | IMPLEMENTADA NÃO VERIFICADA; sem API: "Não foi possível carregar a equipe." e, no convite, "Convite inválido." (mesmo com rede fora; ver PRD-08) | `antes-logado-rede-app_equipe-m.png`, `antes-convite-m.png` |

Responsividade medida (Playwright, `scrollWidth > clientWidth`): **sem rolagem horizontal** em nenhuma das telas
testadas a 390 px, **exceto** o cadastro com erro de validação do servidor (642 px em tela de 390), já corrigido.
Landing no celular: 11.597 px de altura (cerca de 14 telas).

### Como a verificação foi feita

- Playwright: `playwright-core@1.56.1` instalado só no scratchpad, usando o Chromium já em cache (`ms-playwright/chromium_headless_shell-1194`). Nenhum navegador baixado.
- "Antes": `vite preview` do build original (porta 5180). "Depois": `vite` dev com as correções (porta 5179). Os dois servidores foram encerrados.
- Scripts: `docs/pie/evidencias/ux/scripts/ux.mjs` (páginas públicas, 390 e 1440 px) e `app.mjs` (16 telas logadas com `/auth/me` simulado e o resto da API abortado).
- Resultados brutos: `docs/pie/evidencias/ux/{antes,depois}-resultados.json`, `{antes,depois}-logado-rede.json`; 82 capturas `.png` na mesma pasta.
- Ressalva: no modo dev aparece o atalho "Acesso rápido para teste" no login. Ele só existe com `import.meta.env.DEV` ou `VITE_SHOW_TEST_LOGINS=true`; confirmei que `admin123` não está no `dist/`.

---

## (c) Oportunidades

Legenda de esforço/risco: B = baixo, M = médio, A = alto.

| ID | Etapa | Problema observado | Evidência | Impacto ao usuário | Esforço | Risco | Prioridade | Fundamentada ou hipótese |
|---|---|---|---|---|---|---|---|---|
| PRD-01 | Eliminar | Mensagem crua da máquina na tela: "Network Error", "timeout of 30000ms exceeded", "Request failed with status code 502" e "validation_error: Validation failed for argument [0] in public org.springframework…". O `api.ts` colava `error: message` e ignorava o `userMessage`. 92 telas mostram `err.message` | `api.ts` (antes), `antes-cadastro-validacao-m.png`, `antes-logado-rede-app_lista-compras-m.png`, `_promocoes`, `_pdvs` | Alto: o dono não entende o que houve e perde a confiança | B | B | P0 | **Fundamentada (reproduzida) — CORRIGIDA** |
| PRD-02 | Antecipar | Falha de API vira estado vazio que tranquiliza: Decidir "Nada para decidir agora", Produtos "Ainda sem cálculo de tração", encarte "não está mais no ar", pareamento "Código inválido" | `antes-logado-rede-app_decidir-m.png`, `depois-logado-rede-app_produtos-m.png`, `antes-encarte-api-fora-m.png`, `antes-parear-agente-m.png` | Alto: o dono acha que está tudo certo, ou que o link/código venceu, quando é só a internet | B–M | B | P0 | **Fundamentada.** Decidir, encarte e pareamento CORRIGIDOS; Produtos pendente |
| PRD-03 | Eliminar | Telas que ficam carregando para sempre ou em branco quando a API falha: Indústrias e distribuidores ("Carregando…"), Planos (em branco), Integrações (erro e spinner ao mesmo tempo), Conta (2 spinners) | `depois-logado-rede-app_compras-digitais-m.png`, `antes-logado-rede-app_planos-m.png`, `_integracoes`, `_configuracoes` | Médio | B | B | P1 | **Fundamentada.** Planos CORRIGIDA; o resto pendente |
| PRD-04 | Juntar | Landing com planos fixos no código (Essencial R$ 197 "1 PDV / 1 usuário", Profissional "Até 5 usuários") enquanto a semente do catálogo (`V36__plan_catalog.sql`) dá ao Essencial 3 caixas e 5 usuários e ao Profissional 3 lojas, 10 caixas e 15 usuários. Já existe `GET /api/v1/plans` público | `Landing.tsx:129-175`, `V36__plan_catalog.sql:59-66`, `SecurityConfig.java:80` | Alto (comercial): promessa diferente do que o sistema cobra e libera | M | M (comercial) | P1 | Fundamentada no código; **hipótese** quanto aos valores de produção (o super admin pode ter editado o catálogo) |
| PRD-05 | Juntar | Duas formas de ligar o caixa: colar chave (`AgentDownload` passo 3, PDVs "Configure a URL da API e a chave") e QR/código com login (`/parear-agente`). A tela de dentro do app só ensina a chave | `AgentDownload.tsx:86-88`, `PDVs.tsx:289,463`, `AgentPairing.tsx` | Alto na ativação: copiar um segredo é o passo onde o leigo trava | M | M | P1 | Fundamentada (código); efeito na ativação é hipótese a medir |
| PRD-06 | Antecipar | Papéis COMPRADOR, FINANCEIRO e LEITURA veem todos os botões e só descobrem o bloqueio no 403 depois de clicar | `App.tsx:83-101`, `navigation.ts` (`ownerOnly` por `role`), `api.ts` (403 → `userMessage`) | Médio: frustração da equipe e chamados ao dono | M | B | P2 | Fundamentada (código); não executada com papéis reais |
| PRD-07 | Eliminar | Jargão que continua na frente do dono: "Certeza baixa/média/alta" (`copilot/shared.tsx:39`), "tração" (15 ocorrências; ex.: Produtos "Ainda sem cálculo de tração"), "URL da API" em Conta e Caixas, SHA256 no download, "matriz" em Equipe, "PDV" em Caixas | grep em `screens/`, `depois-logado-rede-app_produtos-m.png` | Médio | B | B | P2 | Fundamentada. Pareamento, download público e "Copiloto" (2 textos) CORRIGIDOS |
| PRD-08 | Eliminar | Telas que ainda trocam a mensagem do servidor por uma genérica, ou que dizem "inválido" quando é rede: convite ("Convite inválido." com a rede fora), Contar ("Não foi possível carregar os produtos." sem botão de tentar de novo) | `AcceptInvite.tsx:27`, `antes-convite-m.png`, `StockCount.tsx:29` | Médio: o convidado acha que o link é ruim e desiste | B | B | P2 | Fundamentada (reproduzida) |
| PRD-09 | Juntar | Contagem de estoque em dois lugares (web `/app/contar` digitando e Bipaê bipando), com textos diferentes. Na web ainda aparece o EAN em cada linha | `StockCount.tsx`, `ConfereApp.tsx`, Bipaê | Médio | M | B | P2 | Hipótese: o uso real de cada canal precisa de dado |
| PRD-10 | Eliminar | Login e cadastro sem `h1` (o título é `h2`). Links de rodapé e do menu da Landing com 17–20 px de altura (alvo de toque abaixo de 44 px) | `antes-resultados.json` (`h1=[]`, `smallTargets`) | Baixo a médio (acessibilidade e leitor de tela) | B | B | P3 | Fundamentada (medida) |
| PRD-11 | Juntar | O `api.ts` não trata `/encarte/*`, `/para-industria`, `/conectar` e `/desenvolvedores` como páginas públicas no 401. Hoje essas páginas só chamam endpoints públicos, então não acontece; um endpoint protegido no futuro mandaria o cliente do encarte para o login | `api.ts`, lista `publicPaths` | Baixo hoje | B | B | P3 | Hipótese (risco latente) |
| PRD-12 | Automatizar | O CSS global (296 kB / 49 kB gzip) carrega no encarte público e no Bipaê, abertos no 4G do cliente e do conferente | build (a) | Médio no celular com internet fraca | M | M | P3 | Fundamentada (tamanho medido); ganho real é hipótese (falta medir LCP) |
| PRD-13 | Juntar | Ainda valem da auditoria de 20/10: um cálculo só de "ganho" para Início, Decidir e a decisão; teto de bom senso nos números; menu de 13 para 9 itens ("Vendedores e campanhas" junto de "Indústrias e distribuidores"; Integrações dentro de Caixas) | `AUDITORIA-PAINEL-LEIGO.md` §4 C/D; `navigation.ts` ainda tem as duas páginas de fornecedor separadas | Alto | M–A | M | P1 | Fundamentada na auditoria anterior; menu conferido no código atual |

**Top 5:** PRD-01 (feito), PRD-02, PRD-04, PRD-05, PRD-13.

---

## (d) Correções feitas (só frontend, sem mudar fluxo comercial nem de pagamento)

| Arquivo | O que mudou | Prova |
|---|---|---|
| `frontend/src/services/api.ts` | Uma função `friendlyErrorMessage` monta a frase que todas as telas mostram em `error.message`. Sem rede: "Sem conexão com o MercadoFlow. Confira a internet e tente de novo." Tempo esgotado: "Demorou mais que o normal…". `validation_error` mostra o `userMessage` (o campo que falhou). Mensagens genéricas do tratador ("Requisicao invalida") cedem lugar ao `userMessage`. Resposta só com `{ error: "frase" }` (pareamento, pagamento) agora mostra a frase em vez de "Request failed with status code 400". 5xx sem corpo, 404 e 429 ganham frase própria. Sai o prefixo técnico `codigo: `. 401, 402 e 403 continuam como antes | antes/depois: cadastro, lista de compras, ofertas, caixas, planos |
| `frontend/src/screens/Register.tsx` | Caixa de erro com `role="alert"` e quebra de texto longo (acabou a rolagem horizontal de 642 px). Escolha de plano com `role="group"`, `aria-labelledby` e `aria-pressed` | `depois-cadastro-validacao-m.png` (`overflowX=null`) |
| `frontend/src/screens/AgentPairing.tsx` | Sem rede, mostra "Sem conexão com o MercadoFlow" e um botão "Tentar de novo", em vez de "Código inválido ou expirado". "PDV" virou "caixa" nos textos da tela | `depois-parear-agente-m.png` |
| `frontend/src/screens/PublicEncarte.tsx` | Só 404/410 mostram "Estas ofertas não estão mais no ar". Rede ou servidor fora mostram "Não foi possível abrir as ofertas agora", com botão de 44 px "Tentar de novo" | `depois-encarte-api-fora-m.png`, `depois-encarte-404-m.png` |
| `frontend/src/screens/decidir/queue.ts`, `frontend/src/screens/Decide.tsx` | O hook expõe `failed` quando as duas buscas falham sem dado guardado. O Decidir mostra "Não foi possível carregar as decisões" com "Tentar de novo" no lugar de "Nada para decidir agora" | `depois-logado-rede-app_decidir-m.png` |
| `frontend/src/screens/Plans.tsx` | Falha ao carregar os planos agora mostra a mensagem de erro; antes a tela ficava em branco (rejeição sem tratamento). Checkout e pagamento não foram alterados | `depois-logado-rede-app_planos-m.png` |
| `frontend/src/screens/PublicAgentDownload.tsx` | Passo 2 dizia que a chave fica em "Configurações" (errado): agora diz para entrar com e-mail e senha ou usar Loja › Caixas e agente › Chaves do agente. "XMLs e valide o healthcheck" virou linguagem simples | leitura de código |
| `frontend/src/screens/StockCount.tsx` | Placeholder "0" virou "Qtd.": "0" parecia "não tenho" (achado de 20/10) | leitura de código |
| `frontend/src/screens/copilot/HowItWorks.tsx`, `frontend/src/components/settings/AiCreditsCard.tsx` | "Copiloto" virou "Tino" (glossário da auditoria de 20/10) | leitura de código |

Regressão (§8): typecheck e build passaram de novo. Os mesmos cenários Playwright rodaram antes e depois, e as
outras telas não mudaram (Início, Contar, Encartes, Planta, Assinatura e Equipe já mostravam erro próprio e continuam
iguais). Não verifiquei com backend real. Nenhum commit foi feito.

---

## (e) Pendências

1. **Sem backend local, nenhuma jornada foi VERIFICADA de ponta a ponta** (cadastro com sucesso, pareamento, pedido,
   conferência, contagem, publicação de encarte, checkout, convite). Próximo passo: subir backend e Postgres locais
   (DevSeeder) e rodar `docs/pie/evidencias/ux/scripts/*.mjs` sem as rotas abortadas.
2. Produtos: falha de API aparece como "Ainda sem cálculo de tração" (PRD-02). Indústrias e distribuidores: fica em
   "Carregando…" para sempre. Integrações e Conta: spinner que não para (PRD-03).
3. Convite com a rede fora diz "Convite inválido." (PRD-08). Contar sem botão de tentar de novo.
4. Landing com planos fixos no código e divergentes da semente do catálogo (PRD-04). É decisão comercial: precisa
   do dono do produto e de uma conferência do catálogo em produção.
5. Unificar a ligação do caixa pelo código/QR e esconder a chave (PRD-05). Mexe no fluxo de ativação.
6. Esconder ou desabilitar ações por papel da equipe (PRD-06). Testar com contas COMPRADOR, FINANCEIRO e LEITURA.
7. Glossário restante: "Certeza", "tração", "URL da API", SHA256, "matriz" (PRD-07).
8. As 92 telas com `err?.message || 'Erro…'` passam a receber frases claras pelo `api.ts`, mas os textos de reserva
   ("Erro ao carregar PDVs", "Falha ao…") continuam técnicos e sem "Tentar de novo". Vale um componente único de erro.
9. Bipaê (app Android) não foi executado neste lote: só a tela de entrada do `/confere/` no navegador.
10. Acessibilidade medida só por heurística automática (labels, alvos, `h1`, rolagem horizontal). Contraste e ordem
    de foco não foram medidos com ferramenta (ex.: axe). Fica como hipótese a verificar.

---

## Lote 2 (22/10/2026)

Só frontend. Backend, fluxo de pagamento e funcionalidade comercial não foram tocados. Sem commit.
Padrão reaproveitado do Lote 1 (Decidir): cartão com título "Não foi possível carregar …", a frase clara que o
`api.ts` já monta e o botão "Tentar de novo". Esse padrão virou o componente único
`frontend/src/components/common/LoadError.tsx` (pendência 8 do Lote 1, em parte).

| ID | Correção | Arquivos | Prova | Estado |
|---|---|---|---|---|
| PRD-02 | Produtos: quando a API falha, a aba "Puxam venda" mostrava "Ainda sem cálculo de tração". Agora mostra erro com "Tentar de novo". O mesmo vale para a aba "Todos" (antes uma faixa vermelha "Erro ao carregar produtos" sem botão e, embaixo, "Nenhum produto encontrado"), para o painel "Puxa a venda?" da ficha do produto e para os cartões "Quem puxa a venda", "Giro" e "Onde a loja vendeu" do Início, que antes ficavam com spinner sem fim | `components/common/LoadError.tsx` (novo), `screens/produtos/TractionList.tsx`, `screens/Products.tsx`, `screens/produtos/ProductTractionPanel.tsx`, `screens/Dashboard.tsx` | leitura de código; typecheck e build | CORRIGIDA, NÃO VERIFICADA em navegador |
| PRD-03 | Indústrias e distribuidores ficava em "Carregando…" para sempre: as 4 listas (fornecedores, catálogo, campanhas, pedidos digitais) agora tratam o erro de `useLoad`. Integrações: o spinner para quando a carga falha (fica o aviso de erro e "Tentar de novo"). Conta: os dois spinners (Créditos de IA e Preço na vizinhança) dão lugar ao erro com "Tentar de novo". Outras telas com o mesmo padrão: Contar (erro sem botão, PRD-08), Lista de compras (caixa vermelha sem botão), "Como ele trabalha" do Tino (gaveta em "Carregando…" para sempre, promessa sem `catch`), Vendedores e campanhas ("Nenhum vendedor atende a sua região" quando a API falhava) | `screens/comprar/DigitalSuppliers.tsx`, `screens/Integrations.tsx`, `components/settings/AiCreditsCard.tsx`, `components/product/NeighborhoodPrice.tsx`, `screens/StockCount.tsx`, `screens/ShoppingList.tsx`, `screens/copilot/HowItWorks.tsx`, `screens/comprar/SellerPrivacy.tsx` | leitura de código; typecheck e build | CORRIGIDA, NÃO VERIFICADA em navegador |
| PRD-06 | Regra de papéis espelhada de `TeamPermissions.java` (só leitura, sem alterar) num lugar só: `lib/teamPermissions.ts` com `can(teamRole, area)`, `useTeamPermission()` e a mesma frase do 403. O `teamRole` já vem em `/auth/me` (`MeResponse` → `AuthContext`). (1) Faixa no topo de todas as telas do app para Comprador, Financeiro e Leitura dizendo o que o papel pode. (2) Aviso "Só para ver" (`RoleNotice`) nas telas de ação quando o papel não pode: Contar, Caixas, Encartes, Ofertas, Planta, Indústrias e distribuidores, Vendedores e campanhas, Integrações, Lista de compras, Assinatura e Planos. (3) Botões escondidos ou desabilitados com a frase no `title`: Aprovar/Recusar/Desfazer do Tino (o comprador decide só as de Compras e Recebimento, como no servidor), Aceitar/"Não faz sentido" das recomendações, "Novo encarte", "Novo pedido", "Enviar pedido" digital, "Salvar contagem". Em Assinatura e Planos ficou só o aviso: os botões do pagamento não foram alterados (regra do lote) | `lib/teamPermissions.ts` (novo), `components/common/RoleNotice.tsx` (novo), `components/layout/Layout.tsx`, `screens/copilot/DecisionDesk.tsx`, `components/intelligence/RecommendationDesk.tsx`, `screens/ArtStudio.tsx`, `screens/ShoppingList.tsx`, `screens/StockCount.tsx`, `screens/comprar/DigitalSuppliers.tsx`, `screens/PDVs.tsx`, `screens/Promocoes.tsx`, `screens/StoreMap.tsx`, `screens/comprar/SellerPrivacy.tsx`, `screens/Integrations.tsx`, `screens/MySubscription.tsx`, `screens/Plans.tsx` | leitura de código contra `TeamPermissions.allowed`; typecheck e build | CORRIGIDA nas telas principais, NÃO VERIFICADA com contas reais por papel |
| PRD-07 | "Certeza baixa/média/alta" → "Confiança baixa/média/alta" (o mesmo termo de `utils/plain.confidenceLabel`). "tração" → "puxa venda" (o filtro de Produtos já se chamava "Puxam venda"): Produtos, Início, aba da ficha ("Puxa venda e giro"), Integrações, Conectar e Landing. "URL da API" → "Endereço do MercadoFlow (URL da API)", explicando que o programa do caixa pede esse endereço (Conta e Caixas); passos de instalação em Caixas sem "PDV", "agente" e "chave de API". "SHA256" → "Código de verificação do arquivo (SHA-256)". "matriz" → "loja principal (matriz)" em Equipe | `screens/copilot/shared.tsx`, `screens/produtos/*`, `screens/Products.tsx`, `screens/Dashboard.tsx`, `screens/ProductDetail.tsx`, `screens/Integrations.tsx`, `screens/Connect.tsx`, `screens/Landing.tsx`, `screens/Settings.tsx`, `screens/PDVs.tsx`, `screens/AgentDownload.tsx`, `screens/PublicAgentDownload.tsx`, `screens/Team.tsx` | `grep` sem "tração" nem "Certeza" nas telas do lojista (sobram em `Developers.tsx`, que é para o técnico do ERP, e no super admin) | CORRIGIDA |
| PRD-08 | Convite: sem rede, com 5xx ou com 429 aparece "Não foi possível abrir o convite agora" com "Tentar de novo". "Convite inválido." deu lugar a uma frase que explica o motivo (usado, vencido ou cancelado), só para 4xx. Contar: erro de carga com "Tentar de novo" | `screens/AcceptInvite.tsx`, `screens/StockCount.tsx` | leitura de código; typecheck e build | CORRIGIDA, NÃO VERIFICADA em navegador |
| PRD-10 | `h1` em Login (inclusive o passo do código de 6 dígitos), Cadastro e Convite. O CSS `.login-card.lg-thick h1` recebe o mesmo estilo do `h2`, então o visual não muda. Alvos de toque de 44 px: links do menu e do rodapé da Landing, "Ver como funciona" (2), "Administração", e os links "Esqueci minha senha", "Criar conta grátis", "Entrar" e "Voltar" (`.login-switch`). O espaço entre os itens do rodapé saiu, porque cada link já tem 44 px | `screens/Login.tsx`, `screens/Register.tsx`, `screens/AcceptInvite.tsx`, `styles/liquid-glass.css`, `screens/Landing.tsx` | leitura de código; não foi medido de novo no Playwright | CORRIGIDA, NÃO MEDIDA |
| PRD-11 | No 401 do `api.ts`, também contam como páginas públicas `/para-industria`, `/conectar`, `/desenvolvedores` e tudo que começa com `/encarte/`. A barra final do caminho é ignorada (`/login/` = `/login`) | `services/api.ts` | leitura de código | CORRIGIDA |

**Typecheck e build:** veja a linha final abaixo (resultado real desta rodada).

**Não executado:** Playwright (a coordenação pediu para pular). Não há capturas em `docs/pie/evidencias/ux/lote2/`.
Nenhum servidor vite foi iniciado neste lote.

**Pendências do Lote 2**

1. Validar no navegador (cenários `app.mjs` e `ux.mjs`) e com contas reais COMPRADOR, FINANCEIRO, LEITURA e GERENTE.
   Para isso basta trocar o `teamRole` do `ME` simulado em `app.mjs`.
2. Conforme o servidor, os pedidos digitais (`/commerce/...`) são da área de operação, não de compras: o **comprador não
   pode** enviar pedido digital nem responder campanha. O frontend espelha a regra. Se o comprador deve poder fazer
   isso, a mudança é no backend (`TeamPermissions.area`), fora deste lote.
3. Gerente vê os botões de Assinatura e Planos ativos (só o aviso "Só para ver" aparece). Desabilitar esses botões mexe
   na tela de pagamento e ficou de fora pela regra do lote.
4. Ações secundárias sem trava por papel: botões dentro do editor de encarte, da planta, de Caixas (gerar ou revogar
   chave), de Integrações (autorizar ou revogar) e da Lista de compras (itens). Nesses casos o aviso no topo e a
   frase do 403 continuam valendo. Créditos de IA aparecem só para `role === MARKET_OWNER`, como antes.
5. Continuam sem "Tentar de novo" (falha silenciosa sem impacto de estado falso): temas do encarte, instalador e
   lista de lojas em Caixas, estado de pausa do Tino.
