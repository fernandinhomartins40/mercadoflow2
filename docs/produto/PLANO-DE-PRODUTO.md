# MercadoFlow (antes PDV2Cloud / Mercado Flow 2): plano de produto
> Gerado em 13/12/2026 a partir da auditoria FUSE e de pesquisa de mercado. Commit: 31f8658 (clone raso da main de 08/11/2026; os commits locais do piloto 6ef1dee e 98fa6ad ainda não estão nele). Para implementar com o Claude Code: comece pela seção 9.

---

## 1. Resumo em uma página

**O que é.** Uma plataforma que lê as vendas reais do caixa de um supermercado (o XML da NFC-e, capturado por um agente Windows instalado no computador do PDV, ou enviado direto pelo Bipae) e transforma esses dados em decisões: o que comprar e quanto, o que promover, o que está parado, onde o preço está acima da região. Em volta desse núcleo cresceram muitos módulos: pedido ao fornecedor, estúdio de encartes, planta da loja em 3D com câmeras, conferência de mercadoria por celular (Confere/Bipaê), portal da indústria, portal de vendas B2B, copiloto com IA, cobrança pelo Asaas e um super admin grande.

**Atenção ao nome do repositório.** Apesar do nome antigo "PDV2Cloud", **este produto não é um PDV**. Ele não emite cupom, não fecha caixa e não substitui o sistema do caixa: ele lê o que o PDV já emitiu. O PDV e ERP da casa é o Bipae (repositório separado, fora deste plano), que já se integra ao MercadoFlow como "parceiro da casa" (`docs/INTEGRACAO-BIPAE.md`).

**Para quem.** Dono e comprador de supermercado independente e de rede pequena (1 a 3 lojas), que usa o celular como ferramenta principal (decisões do dono registradas em `docs/mercadoflow-product/DECISION_LOG.md`, itens D-006, D-016, D-017 e D-018).

**Por que alguém pagaria.** Porque o pequeno supermercado compra no "olhômetro": a ruptura média no Brasil ficou em 11,2% até novembro de 2025 e o setor tem cerca de R$ 6 bilhões parados em itens de baixo giro, segundo a Neogrid ([O Povo, 12/01/2026](https://www.opovo.com.br/noticias/economia/2026/01/12/christiane-cruz-da-neogrid-supermercados-tem-rs-6-bilhoes-imobilizados-em-itens-de-baixo-giro.html)). As ferramentas que resolvem isso hoje (Neogrid, Scanntech, TOTVS) foram feitas para redes grandes e indústria. O MercadoFlow entrega a sugestão de compra a partir das notas do próprio caixa, sem exigir ERP nem controle de estoque.

**Estado atual em uma frase.** Motor de análise maduro e muito testado no backend (111 arquivos de teste Java, RLS no PostgreSQL, deploy automatizado com 475 execuções), porém com escopo grande demais, frontend sem nenhum teste, nenhum cliente pagante comprovado e o domínio vencendo em 5 dias.

**Nota da matriz FUSE:** 76 (operacional, classe B).

**Recomendação:** **levar ao mercado, com corte de escopo.** O produto tem núcleo vendável. O que falta é foco (um fluxo principal, de "o que vendeu ontem" a "pedido enviado hoje"), prova com clientes reais e menos módulos visíveis.

**Os 3 próximos passos:**
1. **Renovar `mercadoflow.com` até 18/12/2026** (vence em 5 dias; o site, a API, os apps nativos e o agente Windows apontam para esse domínio). Só o Charles pode fazer.
2. **Subir os dois commits do piloto** (volta automática de imagens no deploy) e travar o resto do escopo: nenhuma frente nova até ter 5 lojas usando.
3. **Rodar um piloto pago com 5 a 10 mercados** (de preferência clientes do Bipae, que já mandam vendas sem instalar nada), medindo "primeiro pedido sugerido enviado" como ativação.

---

## 2. Nome, marca e domínio

### 2.1 Situação encontrada

| Marca | Onde aparece | Domínio | Situação |
|---|---|---|---|
| **MercadoFlow** | landing, logo, apps, e-mails de seed, `APP_PUBLIC_BASE_URL` (`docker-compose.vps.yml:96`, `backend/src/main/resources/application.yml:62`) | `mercadoflow.com` na conta Hostinger | **vence em 18/12/2026** (mapa DNS da auditoria) |
| PDV2Cloud | `README.md`, nome do pacote Java `com.pdv2cloud`, `nginx.conf:31-55` (`api.pdv2cloud.com`, `app.pdv2cloud.com`), `docker-compose.yml:51`, agente Windows (`pdv2cloud-agent/`), nome do workflow | `pdv2cloud.com` e `pdv2cloud.com.br` **não registrados** (conferido em 13/12/2026: os dois estão livres) | nome legado, aponta para domínio que não é seu |
| Bipaê | app de conferência `br.com.bipae.confere` publicado na Play Store (`docs/APPS-NATIVOS.md`), que abre `mercadoflow.com/confere/` | usa o domínio do MercadoFlow | **conflito**: Bipae é também o nome do PDV/ERP da casa (`www.bipae.com.br`, repositório `bipae`) |
| MercadoFlow Gestão | app nativo do painel (`br.com.mercadoflow.gestao`) | `mercadoflow.com/api` | pronto para envio à Play Store |
| Conferê | citado no inventário como produto em PDF | | nome solto, sem domínio |
| Tino | nome do assistente/analista dentro do produto | | personagem, não marca de produto |

Conferência de domínios feita em 13/12/2026 com a ferramenta de disponibilidade do Hostinger:

| Domínio | Situação |
|---|---|
| mercadoflow.com | ocupado (é o seu; precisa renovar) |
| mercadoflow.com.br | **ocupado** por terceiro ou registro não identificado na conta (exige CPF/CNPJ) |
| pdv2cloud.com | livre |
| pdv2cloud.com.br | livre |

### 2.2 Decisão recomendada

1. **O nome do produto é MercadoFlow.** Já tem domínio, logo, apps nas lojas e landing. O nome combina com o produto: fala de mercado (supermercado) e de fluxo (do caixa ao pedido). Ponto fraco: "flow" é palavra estrangeira para um público de dono de mercadinho; compensar com o subtítulo em português ("o analista de compras do seu mercado").
2. **Aposentar "PDV2Cloud"** em tudo que o cliente vê (README, nginx, CORS, instalador, nome do serviço Windows exibido). O nome promete um PDV que o produto não é, e o domínio nem é seu. **Não registrar `pdv2cloud.com`** (gasto sem retorno). O nome do pacote Java pode ficar (troca cara e invisível ao cliente).
3. **Arquitetura de marcas da casa** (decisão do Charles, item 11):
   - **Bipae** = PDV e ERP (o caixa).
   - **MercadoFlow** = inteligência de compra, preço e promoção (o analista).
   - **MercadoFlow Confere** = app do conferente (hoje publicado como "Bipaê"). Recomendo renomear a ficha na Play Store para não confundir com o PDV, ou então assumir de vez que "Bipaê" é a família de apps de loja. Não dá para ter as duas leituras.
   - O repositório `mercadoflow` (v1) é arquivado (ver plano próprio em `27-planos-de-produto/mercadoflow/`).
4. `mercadoflow.com.br` está ocupado. Se o Charles quiser o `.com.br`, alguém precisa consultar o titular no Registro.br (whois). Enquanto isso, o `.com` basta.

---

## 3. O que o produto faz hoje

Fonte principal: código do clone em `31f8658`. Os documentos de produto do próprio repositório (`docs/mercadoflow-product/`, `docs/PROPOSTA-*.md`, `docs/AUDITORIA-*.md`) foram usados como apoio e conferidos contra o código quando possível. Caminhos Java abaixo são relativos a `backend/src/main/java/com/pdv2cloud/`.

### 3.1 Arquitetura

| Parte | Tecnologia | Pasta |
|---|---|---|
| API | Spring Boot (Java 17), JPA, Flyway (114 migrações até V99+), PostgreSQL com Row-Level Security | `backend/` |
| Web e apps | React 18, Vite 7, Tailwind 4, Capacitor 7 (Android e iOS) | `frontend/` |
| Agente do caixa | Python, serviço Windows, fila local, HMAC | `pdv2cloud-agent/` |
| Configurador do agente | Electron + React | `pdv2cloud-config/` |
| Câmeras (fluxo de clientes) | Python, detector, instalador próprio | `mercadoflow-cameras/` |
| Coletores de catálogo e preço | Python (crawler de supermercados, preços estaduais) | `scripts/catalog/`, `scripts/state_prices/`, `deploy/collectors/` |
| Deploy | 3 workflows no GitHub Actions, imagens no GHCR, VPS-B | `.github/workflows/`, `deploy/` |

### 3.2 Funcionalidades por módulo (com evidência)

| Módulo | O que faz | Evidência |
|---|---|---|
| Captura de vendas | Agente lê XML de NFC-e/NF-e em pastas do PDV, guarda em fila local e envia com HMAC; pareamento por código | `pdv2cloud-agent/service/watcher.py`, `queue_manager.py`, `transmitter.py`; `controller/IngestController.java`; `service/AgentPairingService.java`; telas `frontend/src/screens/AgentPairing.tsx`, `PDVs.tsx` |
| Vendas direto do Bipae | Lote de até 500 vendas, cancelamento por chave, conexão com 1 clique ("Conectar ao MercadoFlow") | `docs/INTEGRACAO-BIPAE.md`; `controller/PartnerApiController.java`; migrações `V95__first_party_partner.sql`, `V96__bipae_native.sql` |
| Ativação guiada | Checklist de 3 passos (agente, primeira nota, primeira análise) no Painel | `service/ActivationService.java`; `frontend/src/config/features.ts` (`FEATURE_ACTIVATION_CHECKLIST_ENABLED = true`) |
| Oportunidades e recomendações | Detectores e motor que geram oportunidades priorizadas com ação (comprar, promover, liquidar, ajustar preço) e medem o resultado depois | `service/opportunity/OpportunityEngine.java`, `RecommendationEngine.java`; telas `screens/Decide.tsx`, `screens/decidir/`, `screens/copilot/DecisionDesk.tsx` |
| Decisão vira pedido | Aceitar "comprar" coloca o item no rascunho do pedido do fornecedor | `service/opportunity/RecommendationOrderService.java` (fecha a ruptura apontada em `01-CURRENT-PRODUCT.md` §5, decisão D-011) |
| Pedido ao fornecedor | Rascunho, envio, recebimento, fornecedores digitais | `service/SupplierOrderService.java`; `controller/SupplierOrderController.java`, `SupplierController.java`; telas `screens/ShoppingList.tsx`, `screens/comprar/BuyDesk.tsx`, `DigitalSuppliers.tsx` |
| Produtos e tração | Curva, giro, combos, previsão, produtos que pedem atenção | `controller/TractionController.java`; `screens/Products.tsx`, `ProductDetail.tsx`, `screens/produtos/` |
| Clientes do mercado | Inteligência de clientes por CPF com hash e k-anonimato | `screens/CustomerIntelligence.tsx`; doc `PLANO_EVOLUCAO_INTELIGENCIA_MERCADOFLOW.md` |
| Preço da região | Preços locais e estaduais (estaduais desligados por flag) | `controller/LocalPriceController.java`, `StatePriceController.java`; `features.ts` (`FEATURE_STATE_PRICES_ENABLED = false`) |
| Promoções e campanhas | O que promover, efetividade, impacto de campanha | `controller/CampaignController.java`; `screens/Promocoes.tsx` |
| Encartes e artes | Estúdio de ofertas e artes com temas, render de vídeo | `controller/OfferDesignerController.java`, `ArtStudioController.java`, `PublicArtController.java`; `frontend/src/features/offers-studio/`, `features/art-studio/`; `screens/PublicEncarte.tsx` |
| Planta da loja | Editor de planta, prateleiras, 3D, corredor, mapa de calor, bipar produto na prateleira | `controller/StoreMapController.java`; `frontend/src/features/store-map/` (`shelves.ts`, `editor/ShelfEditor.tsx`, `editor/ShelfScan.tsx`); doc `docs/MAPA-DA-LOJA-E-CAMERAS.md` |
| Câmeras | Contagem de movimento na loja enviada à planta | `mercadoflow-cameras/app/detector.py`, `pipeline.py`; `controller/AgentStoreTrafficController.java`; `features/store-map/TrafficPanel.tsx` |
| Confere (conferência de mercadoria) | App do conferente: lê NF-e de entrada, confere itens, créditos de leitura | `controller/ConfereController.java`, `PublicConfereController.java`, `PartnerConfereController.java`; `frontend/src/features/confere/`; `screens/ConfereApp.tsx` |
| Contagem de estoque | Contagem por celular | `controller/StockCountController.java`; `screens/StockCount.tsx` |
| Copiloto e IA | Perguntas aos dados, agentes, créditos de IA, BYOK | `controller/CopilotController.java`, `CopilotAgentsController.java`, `DataChatController.java`, `AiCreditsController.java`, `AiSettingsController.java`; `screens/DataChat.tsx` |
| MCP | Servidor MCP para IA externa ler os dados | `controller/McpController.java`; `frontend/public/mcp/` |
| Resumo semanal | Digest semanal | `job/WeeklyDigestJob.java`; `controller/WeeklyDigestController.java` |
| Rede | Visão consolidada de várias lojas | `controller/NetworkIntelligenceController.java`; `screens/NetworkView.tsx` |
| Portal da indústria | Sell-out anônimo para fabricantes | `controller/IndustryPortalController.java`; `screens/industria/`; doc `docs/PROPOSTA-INDUSTRIA.md`; migração `V78__industry_platform.sql` |
| Portal de vendas B2B | Distribuidor/indústria vende ao mercado (catálogo, preços, campanhas, pedidos) | `controller/SellerPortalController.java`, `MarketCommerceController.java`; `screens/vendas/`; doc `docs/PROPOSTA-MERCADOFLOW-VENDAS.md`; migração `V94__commerce.sql` |
| API para ERPs de terceiros | Parceiros com escopos e consentimento | `controller/PartnerApiController.java`, `MarketIntegrationController.java`; `screens/Integrations.tsx`, `Developers.tsx` |
| Equipe e acesso | Convites, papéis, 2FA | `controller/TeamController.java`; migração `V75__team_roles_invites_2fa.sql`; `screens/Team.tsx`, `AcceptInvite.tsx` |
| Assinatura e cobrança | Planos Gratuito, Essencial (R$ 197), Profissional (R$ 397), Rede; adicionais "loja extra" (R$ 79) e "usuário extra" (R$ 19); Asaas (Pix, boleto, cartão) | `V36__plan_catalog.sql:61-64`, `V74__plan_features_and_addons.sql:101-103`, `V73__asaas_billing.sql`; `controller/AsaasWebhookController.java`, `BillingController.java`, `MySubscriptionController.java`; `screens/Plans.tsx`, `MySubscription.tsx` |
| LGPD | Exportação de dados pessoais, exclusão de conta, pedidos de privacidade, termos e contrato de operador | `controller/PrivacyController.java`, `PersonalDataExportController.java`, `AccountDeletionController.java`; `screens/PrivacyRequests.tsx`, `screens/legal/` |
| E-mail e WhatsApp | Webhooks do Velomail e do WhatsApp | `controller/VeloMailWebhookController.java`, `WhatsAppWebhookController.java` |
| Super admin | Clientes, assinaturas, catálogo global, crawler, IA, indústrias, parceiros, temas, Confere, comércio (77 endpoints segundo `01-CURRENT-PRODUCT.md`) | `screens/SuperAdmin*.tsx` (19 telas), `controller/SuperAdmin*.java` |

### 3.3 O que está no ar

- `mercadoflow.com` respondeu em 11/12/2026 (verificação pública da auditoria). O workflow de deploy publica em `https://mercadoflow.com` (`.github/workflows/deploy-pdv2cloud-web.yml:342`).
- Instalador do agente com build verde em 07/12/2026.
- App Bipaê (Confere) publicado na Play Store, versão 1.0.2; app MercadoFlow Gestão pronto para envio; iOS sem conta Apple (`docs/APPS-NATIVOS.md`).

---

## 4. O que falta ou está quebrado

| # | Problema | Evidência | Gravidade |
|---|---|---|---|
| 1 | Domínio `mercadoflow.com` vence em 18/12/2026 | mapa DNS da auditoria | crítica |
| 2 | Commits do piloto (volta automática de imagens no deploy) ainda sem push | registro do piloto, commits 6ef1dee e 98fa6ad | alta |
| 3 | Frontend sem nenhum teste automatizado, sem lint | `find frontend/src -name '*.test.*'` retorna 0; `frontend/package.json` sem script de teste | alta |
| 4 | Escopo excessivo: cerca de 15 páginas e 30 abas só para o dono; ainda há indústria, vendas B2B, câmeras, 3D, artes, MCP | `docs/PROPOSTA-PAINEL-3-PASSOS.md` §1.1; lista de telas em `frontend/src/screens/` | alta (produto) |
| 5 | Nenhum mercado piloto real registrado nas decisões; métricas de uso desconhecidas | `DECISION_LOG.md` D-009 | alta (produto) |
| 6 | Em produção, o mercado de teste acumulou 3.919 recomendações abertas, quase todas com valor R$ 0 e certeza 0; linguagem técnica (Classe AX, GMROI) | `docs/AUDITORIA-EXPERIENCIA-E-PLANO.md` §2 (07/10/2026) | alta (confiança) |
| 7 | 100% dos produtos sem custo real: decisões de preço e desconto usam margem fixa de 25% | `docs/PROPOSTA-DECISOES-E-INTEGRACAO.md` §1 | alta |
| 8 | Notificação fora do app: decisão do dono é push via PWA, mas não há Web Push no backend | busca por push/vapid em `backend/src/main/java` sem resultado; D-020 | média |
| 9 | Swagger público em produção | `config/SecurityConfig.java:74` (`/swagger-ui/**` e `/v3/api-docs/**` com `permitAll`) | média |
| 10 | CPF do consumidor possivelmente em claro no banco e nos backups; backup sem cópia externa | `PROJECT_STATE.md` riscos 21 (SEC-04, OPS-03); a conferir no código atual | média (LGPD) |
| 11 | Deploy por SSH com arquivo de senha, não chave | `.github/workflows/deploy-pdv2cloud-web.yml` passo "Prepare SSH password file" | média |
| 12 | Banco não volta junto no rollback (Flyway ignora migrações futuras) | registro do piloto, "Limite conhecido" | média |
| 13 | Cota do Gratuito rejeita notas acima de 1.000 por semana, o que distorce a análise | `DECISION_LOG.md` D-027; `service/PlanService.java` | média |
| 14 | Nomes antigos e domínio alheio (`pdv2cloud.com`) em nginx e CORS | `nginx.conf:31-55`, `docker-compose.yml:51` | baixa |
| 15 | Instalador do agente sem assinatura digital (Windows SmartScreen assusta o dono, que é quem instala, D-014) | `docs/APPS-NATIVOS.md` | média |
| 16 | Conflito de marca Bipaê (app de conferência) com Bipae (PDV) | seção 2 | média |
| 17 | Script que extrai produtos do InfoPrice com e-mail e senha de uma conta | `README.md` seção "Catalogo externo (InfoPrice)", `scripts/catalog/extract_infoprice_products.py` | risco jurídico (ver 11) |
| 18 | Contas de teste e conta descartável criadas em produção | `PROJECT_STATE.md` riscos 17 e 19 | baixa |
| 19 | Documentação dispersa: 70 arquivos `.md`, vários planos que se sobrepõem, manual do usuário desatualizado | raiz do repo e `docs/`; `01-CURRENT-PRODUCT.md` §8 | baixa |
| 20 | Telas órfãs e duplicadas (pedidos a fornecedor, telas antigas de ofertas) | `01-CURRENT-PRODUCT.md` §8 (a conferir se ainda existem) | baixa |
| 21 | Sem `CLAUDE.md`/`AGENTS.md` na raiz (só `.agents/workflows` com regras de frontend) | raiz do repo | baixa |

---

## 5. Pesquisa de mercado

### 5.1 Público e problema

- **Tamanho do setor.** O varejo alimentar faturou R$ 1,14 trilhão em 2025 (9,02% do PIB), com 439.728 lojas; empresas do Simples responderam por R$ 167,1 bilhões (15%) desse total ([Central do Varejo, Ranking ABRAS 2026](https://centraldovarejo.com.br/varejo-alimentar-brasileiro-faturou-r-114-trilhao-em-2025-aponta-ranking-abras-2026/?amp=1)).
- **O público do MercadoFlow.** Lojas pequenas, de 1 a 4 caixas: mais de 400 mil, cerca de 35% de um mercado de mais de R$ 550 bilhões, segundo a reportagem sobre a Mercê do Bairro ([Startupi](https://startupi.com.br/startup-que-oferece-marketplace-para-pequenos-mercados-recebe-aporte-de-r-53-milhoes/)). A Senior cita, com base no Sebrae, 76 mil pequenos varejistas alimentares ([Senior](https://www.senior.com.br/noticias/supermercado-starter)). Os números diferem por critério; o recorte que interessa (loja com PDV que emite NFC-e e tem comprador) é **inferido** entre 76 mil e 400 mil lojas.
- **A dor.** Ruptura de 11,2% em 2025 e cerca de 6% do estoque (R$ 6 bilhões) parado em baixo giro; o nível saudável seria de um dígito ([O Povo, entrevista com a Neogrid](https://www.opovo.com.br/noticias/economia/2026/01/12/christiane-cruz-da-neogrid-supermercados-tem-rs-6-bilhoes-imobilizados-em-itens-de-baixo-giro.html)).
- **Quem decide e quem usa.** Dono paga; comprador/encarregado opera no celular (D-016, D-018). O dono instala o agente sozinho (D-014), o que exige instalação à prova de leigo.

### 5.2 Concorrentes

Preços vistos entre 11 e 13/12/2026 (data da leitura indicada na fonte quando a página é cópia armazenada).

| Nome | País | O que faz | Preço público | Ponto forte | Ponto fraco | Fonte |
|---|---|---|---|---|---|---|
| Neogrid (com Horus e Predify) | Brasil | Gestão de cadeia, índice de ruptura, dados de varejo, precificação | Não achei preço público | Marca e dados do setor inteiro; comprou Horus e Predify | Feito para indústria e redes grandes | [Supervarejo](https://www.supervarejo.com.br/tecnologia/neogrid-conclui-aquisicao-das-marcas-horus-e-predify), [O Povo](https://www.opovo.com.br/noticias/economia/2026/01/12/christiane-cruz-da-neogrid-supermercados-tem-rs-6-bilhoes-imobilizados-em-itens-de-baixo-giro.html) |
| Scanntech | Uruguai/Brasil | Dados de venda do PDV para varejo, indústria e distribuidor | Não achei preço público | Mais de 60 mil pontos de venda e mais de 40 mil lojas independentes conectadas | O valor principal vai para a indústria; o lojista é fonte de dados | [Brazil Journal](https://braziljournal.com/brands/como-a-scanntech-potencializa-resultados-no-varejo-na-industria-e-nos-distribuidores/) |
| TOTVS Consinco / TOTVS Varejo Supermercados | Brasil | ERP completo para supermercado, com precificação por IA | Sob consulta | Profundidade, fiscal | Caro e longo de implantar para loja pequena | [TOTVS](https://www.totvs.com/varejo/) |
| Senior Supermercado Starter | Brasil | ERP simplificado para 1 loja e até 5 caixas, por assinatura | "Valores diferenciados", sem licença nem implantação; preço não publicado | Marca grande mirando o pequeno | É ERP: exige trocar o sistema | [Senior](https://www.senior.com.br/noticias/supermercado-starter) |
| Omie / Bling | Brasil | ERP genérico com PDV | Omie a partir de R$ 339/mês; Bling a partir de R$ 60/mês | Preço e marca | Sem inteligência de compra por venda | [Hackceleration](https://hackceleration.com/pt/labs/melhor/erp-para-pequenas-industrias) |
| Smartstore xSmart AI | Brasil | IA que manda recomendações diárias de reposição e preço por WhatsApp | Exclusivo da rede (mais de 2 mil lojas autônomas) | Prova: +18% de receita no piloto que seguiu a IA | Fechado à própria rede; mostra que o modelo funciona | [Mercado&Consumo, 20/06/2026](https://mercadoeconsumo.com.br/20/06/2026/tecnologia/smartstore-cria-consultor-de-varejo-com-ia-e-aumenta-a-receita/amp/) |
| Mercê do Bairro | Brasil | Marketplace de compras para pequenos mercados, com prazo e crédito | Gratuito para o lojista (ganha na venda); aporte de R$ 53 milhões | Resolve a compra e o pagamento | Não analisa as vendas da loja | [Startupi](https://startupi.com.br/startup-que-oferece-marketplace-para-pequenos-mercados-recebe-aporte-de-r-53-milhoes/) |
| Mob2con | Brasil | Execução no PDV e combate à ruptura | Não achei preço público | Foco em ruptura | Voltado à indústria e força de campo | [Startups.com.br](https://startups.com.br/negocios/rodada-de-investimento/mob2con-levanta-r-5-mi-para-reduzir-ruptura-no-varejo/) |
| Blue BI Solution | Brasil | Base de inteligência para prospectar supermercados | R$ 349 por mês | Preço público | Outro público (quem vende para supermercado) | [Asaas, link público](https://www.asaas.com/c/xmr2q0pl8dy6qgpk) |
| Bipae | Brasil (casa) | PDV e ERP | ver repositório próprio | Já integra com o MercadoFlow sem agente | É PDV, não análise; **concorrente interno só na marca** | `docs/INTEGRACAO-BIPAE.md` |

### 5.3 Tamanho e tendências (só com fonte)

- R$ 1,14 trilhão e 439.728 lojas em 2025 ([Central do Varejo](https://centraldovarejo.com.br/varejo-alimentar-brasileiro-faturou-r-114-trilhao-em-2025-aponta-ranking-abras-2026/?amp=1)).
- Ruptura média perto de 13% historicamente e 11,2% em 2025 ([O Povo](https://www.opovo.com.br/noticias/economia/2026/01/12/christiane-cruz-da-neogrid-supermercados-tem-rs-6-bilhoes-imobilizados-em-itens-de-baixo-giro.html)).
- IA de recomendação diária por WhatsApp já é prática em redes autônomas, com 18% de aumento de receita relatado ([Mercado&Consumo](https://mercadoeconsumo.com.br/20/06/2026/tecnologia/smartstore-cria-consultor-de-varejo-com-ia-e-aumenta-a-receita/amp/)).
- Dinheiro de risco entrando em soluções para o pequeno mercado (Mercê do Bairro, R$ 53 milhões) ([Startupi](https://startupi.com.br/startup-que-oferece-marketplace-para-pequenos-mercados-recebe-aporte-de-r-53-milhoes/)).
- Cobrança de mensagens do WhatsApp Business: desde 01/10/2026, mensagens de serviço e utilidade dentro da janela de 24 h passaram a ser cobradas; utilidade cerca de R$ 0,04 a R$ 0,05 por mensagem no RD Station ([RD Station](https://www.rdstation.com/nova-precificacao-meta-2026/)). Importa se o resumo diário sair por WhatsApp.

### 5.4 O que faz o cliente pagar e o que reclama dos concorrentes

O que faria pagar (**inferido** da pesquisa e das decisões do dono):
- Ver em reais quanto deixou de vender por ruptura e quanto tem parado, na primeira semana.
- Receber o pedido sugerido pronto para mandar ao fornecedor no WhatsApp, sem planilha.
- Não precisar trocar de sistema nem cadastrar estoque.

O que se reclama dos concorrentes (encontrado em fontes públicas):
- ERPs grandes: "preço só com proposta comercial", "implantação longa por consultoria", "pesado para fábricas pequenas" (resumo de avaliações no comparativo da [Hackceleration](https://hackceleration.com/pt/labs/melhor/erp-para-pequenas-industrias); mesmo padrão para TOTVS e Sankhya).
- Ferramentas de dados de varejo cobram sob consulta e não publicam preço (Neogrid, Scanntech, Mercafácil: nenhum preço público encontrado).
- Não achei reclamações específicas de lojistas sobre sugestão de compra; esta lacuna deve ser coberta com entrevistas no piloto.

### 5.5 Diferencial possível

1. **Sugestão de compra a partir das notas do próprio caixa, sem estoque e sem ERP** (D-019, D-025). Nenhum concorrente encontrado oferece isso com preço público ao pequeno.
2. **Instala sozinho ou já vem no Bipae.** Para cliente Bipae, zero instalação.
3. **Preço da região na tela de preço** (preços locais coletados), para o dono não ficar caro sem saber.
4. **Prova de resultado**: o produto já mede o resultado de cada decisão (`RecommendationOutcome`); isso vira relatório "quanto o MercadoFlow te fez ganhar este mês", a peça de retenção mais forte.

---

## 6. Proposta de produto

**Posicionamento em uma frase.** O MercadoFlow é o analista de compras do mercado de bairro: lê o que o caixa vendeu e entrega, todo dia no celular, o pedido certo e o que promover, sem trocar de sistema.

**Cliente ideal.** Supermercado independente ou rede de até 3 lojas, de 2 a 10 caixas, com comprador dedicado, que emite NFC-e e compra de 10 a 50 fornecedores. Prioridade 1: clientes do Bipae.

**Proposta de valor.**
- Menos ruptura nos itens de giro alto (venda que para de repente vira alerta).
- Menos dinheiro parado (itens sem venda há X dias).
- Pedido sugerido pronto em minutos, enviado por WhatsApp ou PDF.
- Preço alinhado com a região.

**Planos e preços sugeridos** (manter a escada atual decidida pelo dono em D-023, ajustando o conteúdo):

| Plano | Preço | Para quem | O que entra | Lógica |
|---|---|---|---|---|
| Gratuito | R$ 0 | qualquer loja | 1 loja, 90 dias de histórico, "Hoje" com 5 decisões por dia, pedido sugerido de 1 fornecedor | prova o valor em 7 dias sem fachada |
| Essencial | R$ 197/mês | loja única | tudo do núcleo: decisões ilimitadas, pedido para todos os fornecedores, preço da região, resumo semanal, 5 usuários | preço abaixo de um dia de salário de comprador |
| Profissional | R$ 397/mês | rede de até 3 lojas | comparação entre lojas, previsão de 90 dias, encartes, 15 usuários | degrau natural da rede pequena (D-017) |
| Rede | sob consulta | 4 lojas ou mais | contrato | manter |
| Adicionais | R$ 79 por loja extra; R$ 19 por usuário extra | | | já no catálogo (`V74`) |
| Pacote Bipae + MercadoFlow | **sugestão:** desconto de 20% no MercadoFlow para cliente Bipae | cliente Bipae | | decisão do Charles |

Sugestões adicionais: anual com 2 meses grátis; teste de 14 dias do Essencial para quem conectar o agente (o Gratuito continua depois). Os preços finais são decisão do Charles.

**Canais de venda e aquisição.**
1. Base do Bipae (venda cruzada, botão já existe).
2. Revendas e técnicos de automação comercial que instalam PDV (comissão recorrente de 20% a 30%, **inferido** como padrão do setor; confirmar).
3. Associações estaduais de supermercados e feiras regionais.
4. Conteúdo: calculadora "quanto a ruptura custa na sua loja" na landing, com e-mail.
5. Distribuidores e indústrias (portal de vendas) como canal **depois** da base de lojas existir.

**Funil.** Landing com calculadora → cadastro com CNPJ → instalar agente (ou conectar Bipae) → primeira análise em até 24 h → **ativação = primeiro pedido sugerido compartilhado** → resumo diário → conversão no 14º dia com relatório "o que você ganhou".

---

## 7. Inventário completo de melhorias

Prioridade: P0 (antes de vender), P1 (para o produto vendável mínimo), P2 (lançamento e crescimento), P3 (depois). Esforço: P (até 1 dia), M (2 a 5 dias), G (mais de 1 semana).

| ID | Área | Melhoria | Por que importa | Prior. | Esforço | Critério de pronto |
|---|---|---|---|---|---|---|
| MF-001 | infraestrutura | Renovar `mercadoflow.com` por 2 anos ou mais | tudo para de funcionar em 18/12/2026 | P0 | P | whois mostra vencimento em 2028 ou depois |
| MF-002 | infraestrutura | Subir os commits do piloto (volta automática de imagens) | versão quebrada não fica no ar | P0 | P | workflow verde com o job `test-deploy-script` |
| MF-003 | produto | Congelar escopo: esconder do menu do lojista indústria, vendas B2B, câmeras, 3D, MCP, artes avançadas atrás de flags | 45 lugares para procurar algo afastam o cliente | P0 | M | menu do dono com no máximo 5 destinos |
| MF-004 | produto | Tela única "Hoje" com até 5 decisões em reais, linguagem simples | confiança e uso diário | P0 | G | 360 px sem rolagem para as 3 primeiras decisões; zero termos técnicos |
| MF-005 | produto | Fechar recomendações órfãs e com valor R$ 0 automaticamente | 3.919 recomendações abertas destroem a confiança | P0 | M | nenhuma recomendação visível com valor 0 ou certeza 0 |
| MF-006 | produto | Saída do pedido por WhatsApp (texto), PDF e e-mail | D-012; sem isso "ENVIADO" é só status | P0 | M | botão gera texto e PDF com itens e quantidades |
| MF-007 | qualidade | Testes do frontend (Vitest + Testing Library) nas telas do núcleo | hoje 0 testes no front | P0 | M | 30 testes cobrindo Hoje, Comprar, Pedido; rodando no CI |
| MF-008 | qualidade | Typecheck e lint do frontend no CI | erros chegam à produção | P0 | P | job `frontend-check` bloqueia o deploy |
| MF-009 | segurança | Fechar Swagger em produção (só perfil dev ou atrás de login de super admin) | expõe a superfície da API | P0 | P | `GET /swagger-ui/index.html` em produção responde 401 ou 404 |
| MF-010 | segurança | Deploy por chave SSH dedicada, sem arquivo de senha | senha em segredo de CI é alvo | P1 | P | workflow sem `sshpass`; chave restrita ao usuário de deploy |
| MF-011 | LGPD | Confirmar e garantir CPF do consumidor só em hash com sal por loja, inclusive em backups | dado pessoal de terceiros | P0 | M | consulta no banco não acha CPF em claro; teste automatizado |
| MF-012 | infraestrutura | Backup com cópia fora da VPS e teste de restauração mensal | perda total se a VPS cair | P0 | M | restauração testada e registrada |
| MF-013 | marketing/SEO | Trocar "PDV2Cloud" por "MercadoFlow" em tudo que o cliente vê; remover `pdv2cloud.com` do nginx e CORS | marca única | P1 | P | busca por "pdv2cloud" só acha nomes internos de pacote |
| MF-014 | onboarding | Instalador do agente com assinatura de código | SmartScreen assusta quem instala sozinho | P1 | M | instalador assinado sem alerta "editor desconhecido" |
| MF-015 | onboarding | Guia de instalação em vídeo curto e passo a passo por PDV mais comum | o dono instala sozinho (D-014) | P1 | M | 5 lojas instalam sem ajuda humana |
| MF-016 | onboarding | Detecção automática da pasta de XML dos PDVs mais usados | reduz o atrito do pareamento | P2 | M | agente sugere a pasta certa em 3 PDVs testados |
| MF-017 | produto | Conexão Bipae em destaque no cadastro ("Já usa Bipae? Conecte em 1 clique") | ativação sem agente | P1 | P | fluxo testado de ponta a ponta |
| MF-018 | produto | Ciclo de pedido por fornecedor ("peço a cada N dias") no primeiro uso | base da quantidade sugerida (D-025) | P1 | M | sugestão usa o ciclo; teste unitário |
| MF-019 | produto | Sinal "ruptura provável" (venda que para de repente em item de giro alto) | a dor número 1 do setor | P1 | M | detector com teste e exemplo em dados sintéticos |
| MF-020 | produto | Sinal "sem venda há X dias" no lugar de estoque teórico | D-026 | P1 | M | `CapitalOpportunityDetector` não usa mais estoque teórico |
| MF-021 | produto | Custo informado pelo lojista ou vindo do Confere/NF-e de entrada, com aviso quando for estimado | decisões de preço com margem inventada (25%) | P1 | M | toda decisão de preço mostra a origem do custo |
| MF-022 | produto | Relatório mensal "o que o MercadoFlow te fez ganhar" a partir dos outcomes | retenção e argumento de venda | P1 | M | PDF mensal gerado para cada loja ativa |
| MF-023 | produto | Notificação push (PWA e app Gestão) do resumo diário | D-020; o dono precisa lembrar de abrir hoje | P1 | G | push chega no Android e na web; opt-in |
| MF-024 | produto | Resumo diário opcional por WhatsApp (canal oficial, custo por mensagem repassado no plano) | onde o dono está | P2 | M | envio pelo provedor oficial; custo medido |
| MF-025 | produto | Avisar quando a análise do Gratuito estiver incompleta por cota | D-027 | P1 | P | faixa clara quando notas foram rejeitadas na semana |
| MF-026 | produto | Revisar a escada de planos para que cada degrau tenha 3 ganhos claros | D-023 | P1 | M | página de planos com comparação em linguagem simples |
| MF-027 | vendas/cobrança | Teste de 14 dias do Essencial ao conectar o agente | converte quem já viu valor | P1 | M | estado TRIAL automático e régua de e-mails |
| MF-028 | vendas/cobrança | Plano anual com desconto no Asaas | caixa adiantado e menos cancelamento | P2 | P | checkout anual funcionando |
| MF-029 | vendas/cobrança | Régua de cobrança (aviso, atraso, restrição) toda automática, sem confirmação manual de Pix | proposta de assinaturas §1 | P1 | M | nenhum fluxo de pagamento exige clique do super admin |
| MF-030 | vendas/cobrança | Nota fiscal de serviço automática | obrigação e confiança | P2 | M | NFS-e emitida na confirmação do pagamento |
| MF-031 | vendas/cobrança | Pacote Bipae + MercadoFlow | venda cruzada | P2 | P | cupom ou plano combinado no catálogo |
| MF-032 | UX | Revisão de textos: tirar jargão (Classe AX, GMROI), decimais com vírgula, datas em formato brasileiro | auditoria de experiência | P0 | M | varredura sem termos da lista proibida |
| MF-033 | UX | Reduzir cabeçalhos e altura das telas no celular | telas de 13 mil px no celular | P1 | M | Decidir/Comprar abaixo de 4 mil px a 390 px |
| MF-034 | UX | Estado vazio honesto em toda tela sem dados | falso "tudo em dia" já aconteceu | P1 | P | teste de cada tela com loja sem notas |
| MF-035 | UX | Desfazer na decisão aceita | D-011 exige desfazer | P1 | P | botão desfazer remove o item do rascunho |
| MF-036 | UX | Acessibilidade básica (contraste, teclado, rótulos) nas telas do núcleo | inclusão e qualidade | P2 | M | axe sem violações sérias nas 5 telas principais |
| MF-037 | produto | Estúdio de encartes simplificado (3 modelos, gerar a partir de "o que promover") | valor visível para o dono | P2 | M | encarte gerado em 3 cliques a partir de uma decisão |
| MF-038 | produto | Planta da loja: manter só o modo "montar andando" e onde mais vende; 3D e câmeras como extras do Profissional | escopo | P2 | M | flags e plano aplicados |
| MF-039 | produto | Confere: decidir se é módulo do MercadoFlow ou produto à parte, e alinhar nome | marca e foco | P1 | P | decisão registrada e ficha da loja atualizada |
| MF-040 | produto | Portal da indústria e vendas B2B: congelar até 300 lojas ativas | sem base, não há o que vender à indústria | P1 | P | rotas desligadas por flag em produção |
| MF-041 | produto | "Pergunte aos dados" como botão global, com custo de IA claro | D-005 BYOK e créditos | P2 | M | botão em todas as telas; consumo visível |
| MF-042 | segurança | Revisar MCP: escopo somente leitura, chave por loja, registro de uso | IA externa lendo dados da loja | P1 | M | teste que impede escrita e acesso a outra loja |
| MF-043 | segurança | Teste de isolamento entre lojas nas rotas novas (comércio, indústria, MCP) | RLS precisa cobrir tudo | P1 | M | suíte com usuário de outra loja recebendo 404 |
| MF-044 | segurança | Rotacionar segredos e revisar quem tem acesso ao GHCR e à VPS | higiene | P2 | P | lista de acessos registrada |
| MF-045 | segurança | Política de senha e 2FA obrigatório para super admin | 77 endpoints sensíveis | P1 | P | super admin sem 2FA não entra |
| MF-046 | LGPD | Revisar termos, política de privacidade e contrato de operador com advogado | dado de consumidor e de loja | P1 | M | textos aprovados e versionados |
| MF-047 | LGPD | Registro de consentimento da loja para uso agregado (indústria) | base legal do sell-out | P2 | M | aceite registrado com data e versão |
| MF-048 | LGPD | Decidir sobre o crawler e a extração do InfoPrice (ver 11) | risco jurídico | P0 | P | decisão registrada; script removido ou justificado |
| MF-049 | infraestrutura | Migrações de banco compatíveis com a versão anterior (padrão expandir e depois contrair) | rollback não volta o banco | P1 | M | guia no repo e checagem no CI |
| MF-050 | infraestrutura | Monitoramento externo de disponibilidade e alerta | saber antes do cliente | P1 | P | alerta chega quando `/health` falha 3 vezes |
| MF-051 | infraestrutura | Observabilidade: erros do backend e do frontend agregados | depurar em produção | P2 | M | painel com erros por versão |
| MF-052 | infraestrutura | Medir custo de CPU do render de vídeo e do crawler na VPS compartilhada | VPS dividida com outros apps | P2 | P | relatório de uso por serviço |
| MF-053 | qualidade | Testes de ponta a ponta (Playwright) do fluxo cadastro, pareamento, 1ª nota, 1º pedido | regressões no fluxo que vende | P1 | M | 1 cenário E2E no CI com banco descartável |
| MF-054 | qualidade | Testes de integração com PostgreSQL e RLS no CI (serviço do Actions) | decisão D-034 | P1 | M | job com Postgres e RLS verde |
| MF-055 | qualidade | Testes do agente Python no CI | o agente é a porta de entrada | P1 | M | pytest no workflow do instalador |
| MF-056 | qualidade | Apagar contas de teste e descartáveis de produção | dados falsos e acesso | P1 | P | lista conferida e contas desativadas |
| MF-057 | qualidade | Consolidar documentação: um `docs/README.md` índice; mover planos antigos para `docs/historico/` | 70 `.md` confundem quem chega | P2 | P | raiz só com README e CLAUDE.md |
| MF-058 | qualidade | Criar `CLAUDE.md` na raiz com comandos, regras e o mapa do repositório | acelera o Claude Code | P0 | P | arquivo com build, testes, deploy e regras de frontend |
| MF-059 | qualidade | Remover telas órfãs e código morto de ofertas antigas | manutenção | P2 | M | build sem as telas órfãs |
| MF-060 | marketing/SEO | Landing nova com promessa "pedido certo pelo que vendeu", calculadora de ruptura e provas reais | conversão | P1 | M | landing publicada; evento de cadastro medido |
| MF-061 | marketing/SEO | Páginas por dor (ruptura, estoque parado, preço da região) e por PDV compatível | busca orgânica | P2 | M | 6 páginas indexadas |
| MF-062 | marketing/SEO | Estudos de caso dos pilotos (com autorização) | prova social | P2 | P | 3 casos publicados |
| MF-063 | marketing/SEO | Ficha do app Gestão na Play Store e conta Apple para o iOS | presença onde o dono está | P2 | M | apps publicados |
| MF-064 | suporte | Botão de ajuda com WhatsApp do suporte e base de artigos | dono sozinho instalando | P1 | P | 15 artigos e botão em todas as telas |
| MF-065 | suporte | Diagnóstico remoto do agente (último envio, erros) visível ao suporte | resolver sem ir à loja | P1 | M | tela no super admin com saúde de cada agente |
| MF-066 | suporte | Atualização automática do agente com canal estável e de teste | já existe `updater.py`; garantir canal de teste | P2 | M | atualização em 2 canais testada |
| MF-067 | produto | Eventos de uso do produto (tela vista, decisão aceita, pedido enviado) | sem isso não há métrica | P0 | M | painel com ativação e retenção por loja |
| MF-068 | produto | Programa de piloto: 5 a 10 lojas com acompanhamento semanal | D-009: nenhum piloto real | P0 | M | 5 lojas ativas por 30 dias |
| MF-069 | vendas/cobrança | Programa de revendas com comissão recorrente | canal de escala | P2 | M | contrato e painel de revenda |
| MF-070 | produto | App Gestão com as mesmas telas do núcleo e push | uso no celular (D-018) | P1 | M | publicado na Play Store |

---

## 8. Roteiro em fases

### Fase 0: arrumar a casa (semana 1 e 2)
- **Objetivo:** não cair, não vazar, ter onde medir.
- **Itens:** MF-001, MF-002, MF-009, MF-011, MF-012, MF-048, MF-058, MF-008, MF-067.
- **Critério de saída:** domínio renovado; deploy com volta automática; Swagger fechado; backup externo testado; eventos de uso gravando; `CLAUDE.md` no repo.

### Fase 1: produto vendável mínimo (semanas 3 a 8)
- **Objetivo:** um dono instala sozinho, recebe o pedido sugerido e manda ao fornecedor.
- **Itens:** MF-003, MF-004, MF-005, MF-006, MF-007, MF-017, MF-018, MF-019, MF-020, MF-021, MF-025, MF-032, MF-033, MF-034, MF-035, MF-013, MF-014, MF-015, MF-027, MF-029, MF-064, MF-065, MF-053, MF-054, MF-056, MF-068.
- **Critério de saída:** 5 lojas do piloto ativas por 30 dias; 3 delas enviando pelo menos 1 pedido sugerido por semana.

### Fase 2: lançamento (semanas 9 a 14)
- **Objetivo:** vender sem o fundador na ligação.
- **Itens:** MF-022, MF-023, MF-026, MF-030, MF-031, MF-039, MF-040, MF-042, MF-043, MF-045, MF-046, MF-049, MF-050, MF-060, MF-063, MF-070.
- **Critério de saída:** 20 lojas pagantes; conversão do teste acima de 15%; cancelamento mensal abaixo de 5%.

### Fase 3: crescimento (trimestre seguinte)
- **Objetivo:** canais que escalam e módulos que aumentam o ticket.
- **Itens:** MF-016, MF-024, MF-028, MF-036, MF-037, MF-038, MF-041, MF-044, MF-047, MF-051, MF-052, MF-055, MF-057, MF-059, MF-061, MF-062, MF-066, MF-069; reavaliar portal da indústria e vendas B2B quando houver 300 lojas.
- **Critério de saída:** 100 lojas pagantes; pelo menos um canal (revenda ou Bipae) trazendo 30% das vendas.

---

## 9. Plano de execução para o Claude Code

Regras gerais para todas as tarefas: trabalhar em branch própria, um PR por tarefa; seguir `.agents/workflows/` (regras do frontend: todo texto visível em pt-BR, UTF-8); nunca versionar `.env`; rodar `mvn test` no backend e `npm run build` no frontend antes do PR; push na `main` dispara deploy em produção, então só depois de revisão. Itens que dependem do Charles (domínio, chaves, contas) estão na seção 11, não aqui.

### Tarefa 1: CLAUDE.md na raiz
- **Objetivo:** dar ao Claude Code o mapa do repositório.
- **Fecha:** MF-058.
- **Arquivos:** `CLAUDE.md` (novo); ler `README.md`, `docs/architecture.md`, `docs/deploy.md`, `.agents/workflows/`.
- **Passos:** descrever as 6 partes do monorepo; comandos de build e teste de cada uma; regras de frontend; como o deploy funciona; o que nunca fazer (versionar `.env`, push direto na main).
- **Aceite:** arquivo com seções "Mapa", "Comandos", "Regras", "Deploy", "Não fazer".
- **Como testar:** abrir uma sessão nova e pedir "como rodo os testes do backend?"; a resposta deve vir do arquivo.

```text
Prompt para o Claude Code:
Leia README.md, docs/architecture.md, docs/deploy.md, a pasta .agents/workflows e os três arquivos em .github/workflows. Crie um CLAUDE.md na raiz, em português, com: (1) mapa das pastas backend, frontend, pdv2cloud-agent, pdv2cloud-config, mercadoflow-cameras, scripts e deploy, com uma linha sobre cada; (2) comandos exatos de build e teste de cada parte; (3) as regras obrigatórias do frontend resumidas com link para .agents/workflows; (4) como o deploy é disparado (push na main) e o que ele faz; (5) uma lista "não fazer": versionar .env, push direto na main, mudar migrações já aplicadas. Não altere nenhum outro arquivo.
```

### Tarefa 2: fechar o Swagger em produção
- **Objetivo:** não expor a documentação da API.
- **Fecha:** MF-009.
- **Arquivos:** `backend/src/main/java/com/pdv2cloud/config/SecurityConfig.java`, `backend/src/main/resources/application-production.yml`, teste novo em `backend/src/test/`.
- **Passos:** liberar `/swagger-ui/**` e `/v3/api-docs/**` só fora do perfil `production`; em produção, desligar springdoc por propriedade.
- **Aceite:** com perfil `production`, as duas rotas não respondem 200.
- **Como testar:** teste MockMvc com perfil de produção esperando 401/404; `mvn test`.

```text
Prompt para o Claude Code:
Em backend/src/main/java/com/pdv2cloud/config/SecurityConfig.java a linha com requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll() deixa a documentação aberta em produção. Faça o Swagger e o OpenAPI ficarem disponíveis só quando o perfil ativo não for "production": use a propriedade springdoc.api-docs.enabled e springdoc.swagger-ui.enabled como false em application-production.yml e condicione o permitAll ao perfil. Escreva um teste com @ActiveProfiles("production") que confirme que GET /v3/api-docs não responde 200. Rode mvn test e mostre o resultado.
```

### Tarefa 3: typecheck e lint do frontend no CI
- **Objetivo:** erro de tipo não chega à produção.
- **Fecha:** MF-008.
- **Arquivos:** `frontend/package.json`, `frontend/eslint.config.js` (novo), `.github/workflows/deploy-pdv2cloud-web.yml`.
- **Passos:** adicionar ESLint 9 com regras de React e hooks; script `lint`; job `frontend-check` com `npm ci`, `npm run typecheck`, `npm run lint`; o job de deploy passa a depender dele.
- **Aceite:** job verde na branch; com um erro de tipo proposital, o job falha.
- **Como testar:** abrir PR e ver o job; repetir com erro proposital em branch de teste.

```text
Prompt para o Claude Code:
No frontend (frontend/package.json) já existe o script typecheck. Adicione ESLint 9 com configuração plana (frontend/eslint.config.js) para TypeScript e React (regras recomendadas e react-hooks), e um script "lint". Corrija só os erros que impedem o lint de passar, sem mudar comportamento. Em .github/workflows/deploy-pdv2cloud-web.yml crie um job frontend-check (Node 20, npm ci, npm run typecheck, npm run lint) e faça os jobs de build da imagem do frontend dependerem dele. Não mexa em deploy/ nem nos passos de SSH.
```

### Tarefa 4: testes do frontend no núcleo
- **Objetivo:** proteger as telas que vendem.
- **Fecha:** MF-007.
- **Arquivos:** `frontend/package.json`, `frontend/vitest.config.ts` (novo), testes em `frontend/src/**/__tests__/`, workflow.
- **Passos:** Vitest + Testing Library + jsdom; testar Painel/Hoje (estado vazio, checklist de ativação), lista de compras (pedido ENVIADO não editável), tela de planos (texto "por semana").
- **Aceite:** pelo menos 30 testes passando no CI.
- **Como testar:** `npm test` local e no job `frontend-check`.

```text
Prompt para o Claude Code:
O frontend não tem nenhum teste. Configure Vitest com @testing-library/react e jsdom em frontend/. Escreva testes para: (1) frontend/src/screens/Dashboard.tsx mostrando o checklist de ativação quando a API de /activation diz que não há nota; (2) frontend/src/screens/ShoppingList.tsx impedindo editar um pedido com status ENVIADO; (3) frontend/src/screens/Plans.tsx exibindo a cota "por semana". Simule as chamadas de API (mock do axios). Adicione o script "test" e rode-o no job frontend-check do workflow. Meta: 30 testes passando.
```

### Tarefa 5: eventos de uso do produto
- **Objetivo:** medir ativação e retenção.
- **Fecha:** MF-067.
- **Arquivos:** migração Flyway nova `V1xx__product_events.sql`, entidade e serviço em `backend/.../service/`, endpoint em `controller/`, chamadas no frontend.
- **Passos:** tabela `product_events` (loja, usuário, evento, propriedades, data) com RLS; eventos: `agent_paired`, `first_invoice`, `first_analysis`, `decision_accepted`, `order_shared`, `daily_open`; painel simples no super admin.
- **Aceite:** eventos gravando em ambiente local; tela no super admin com contagem por loja.
- **Como testar:** teste de serviço e de isolamento (loja A não vê eventos da B).

```text
Prompt para o Claude Code:
Crie um registro de eventos de uso do produto no backend Spring Boot. Nova migração Flyway (use o próximo número livre em backend/src/main/resources/db/migration) com a tabela product_events (id, market_id, user_id, event, props jsonb, created_at) e política de RLS igual às outras tabelas por mercado (veja V99__rls_remaining_market_tables.sql). Crie o serviço e um endpoint POST /api/v1/events só para usuários logados, que grava o evento do mercado do próprio usuário. Grave no backend os eventos agent_paired, first_invoice e first_analysis onde eles já acontecem (AgentPairingService, ingestão, ActivationService). No frontend, envie decision_accepted, order_shared e daily_open. Escreva testes, inclusive um que prove que um mercado não lê eventos de outro.
```

### Tarefa 6: tirar o nome PDV2Cloud do que o cliente vê
- **Objetivo:** marca única.
- **Fecha:** MF-013.
- **Arquivos:** `README.md`, `nginx.conf`, `docker-compose.yml`, `pdv2cloud-config/src/renderer/components/*.tsx`, textos do instalador em `pdv2cloud-agent/installer/`, nome dos workflows.
- **Passos:** trocar nome exibido; remover `api.pdv2cloud.com` e `app.pdv2cloud.com`; manter pacote Java e nomes de pasta.
- **Aceite:** `grep -ri pdv2cloud` só acha nomes internos (pacote, pasta, imagem).
- **Como testar:** build do configurador Electron e do frontend.

```text
Prompt para o Claude Code:
O produto se chama MercadoFlow; "PDV2Cloud" é nome legado e o domínio pdv2cloud.com não é nosso. Troque o nome exibido ao usuário por "MercadoFlow" no README.md, nos textos do configurador Electron (pdv2cloud-config/src), nas telas e mensagens do instalador do agente (pdv2cloud-agent/installer) e no nome dos workflows. Em nginx.conf e docker-compose.yml troque api.pdv2cloud.com e app.pdv2cloud.com por mercadoflow.com. NÃO renomeie o pacote Java com.pdv2cloud, as pastas, as imagens do GHCR nem o nome do serviço Windows já instalado (isso quebraria atualizações). Liste no fim o que ficou com o nome antigo e por quê.
```

### Tarefa 7: textos sem jargão e números no formato brasileiro
- **Objetivo:** o dono entende o que lê.
- **Fecha:** MF-032, MF-034.
- **Arquivos:** textos gerados no backend (`service/opportunity/*Interpreter*`, `RecommendationEngine.java`) e telas `screens/Decide.tsx`, `screens/decidir/`, `screens/Dashboard.tsx`.
- **Passos:** lista de termos proibidos (Classe AX, GMROI, cobertura em dias sem explicação); formatação com `Intl.NumberFormat('pt-BR')` e datas `dd/mm`; estado vazio em cada tela.
- **Aceite:** teste que varre os textos gerados e falha se achar termo proibido.
- **Como testar:** testes unitários dos geradores de texto; olhar as telas com loja sem dados.

```text
Prompt para o Claude Code:
Leia docs/AUDITORIA-EXPERIENCIA-E-PLANO.md. Crie uma lista de termos técnicos proibidos na interface do lojista (Classe AX, GMROI e os outros citados) e troque cada um por linguagem de dono de mercado nos textos gerados pelo backend (procure os geradores de texto em backend/src/main/java/com/pdv2cloud/service/opportunity) e nas telas Decide.tsx, decidir/ e Dashboard.tsx. Padronize números com vírgula decimal e moeda R$ e datas dd/mm. Escreva um teste no backend que gere textos de exemplo e falhe se aparecer termo proibido. Cada tela sem dados deve dizer o que falta para aparecer informação.
```

### Tarefa 8: limpar recomendações sem valor
- **Objetivo:** só mostrar decisão que vale dinheiro.
- **Fecha:** MF-005.
- **Arquivos:** `service/opportunity/RecommendationEngine.java`, `OpportunityEngine.java`, job de limpeza, migração para fechar as abertas.
- **Passos:** não criar recomendação com impacto zero ou certeza zero; expirar recomendações cuja oportunidade acabou; migração ou job único para fechar as órfãs existentes.
- **Aceite:** no banco de teste, nenhuma recomendação aberta com valor 0.
- **Como testar:** testes do motor com casos de valor zero.

```text
Prompt para o Claude Code:
Segundo docs/AUDITORIA-EXPERIENCIA-E-PLANO.md, produção acumulou milhares de recomendações abertas com valor R$ 0 e certeza 0, e muitas órfãs. Em backend/src/main/java/com/pdv2cloud/service/opportunity: (1) impeça a criação de recomendação com impacto estimado igual a zero ou confiança zero; (2) ao fechar ou expirar uma oportunidade, feche a recomendação ligada; (3) crie um job idempotente que feche as órfãs existentes, registrando quantas fechou. Não apague dados, só mude o status. Escreva testes para os três casos e rode mvn test.
```

### Tarefa 9: pedido sai por WhatsApp, PDF e e-mail
- **Objetivo:** fechar o ciclo da compra.
- **Fecha:** MF-006.
- **Arquivos:** `service/SupplierOrderService.java`, endpoint novo de exportação, `screens/ShoppingList.tsx` e `screens/comprar/BuyDesk.tsx`.
- **Passos:** gerar texto formatado para WhatsApp (link `wa.me` com texto, sem API paga), PDF do pedido e envio por e-mail via Velomail; marcar ENVIADO só após uma dessas ações.
- **Aceite:** os 3 canais funcionam em ambiente local; evento `order_shared` gravado.
- **Como testar:** teste do gerador de texto e do PDF; teste de tela com o botão.

```text
Prompt para o Claude Code:
Hoje marcar um pedido como ENVIADO em SupplierOrderService não envia nada. Implemente três saídas para um pedido: (1) texto pronto para WhatsApp (abrir https://wa.me/?text=... com a lista de itens e quantidades, sem API paga); (2) PDF do pedido com a marca da loja; (3) envio por e-mail pelo serviço de e-mail já usado no backend (Velomail). O status vira ENVIADO quando o usuário usa uma das saídas, e o evento order_shared é gravado. Ajuste frontend/src/screens/ShoppingList.tsx e screens/comprar/BuyDesk.tsx com os botões. Testes para o gerador de texto e de PDF.
```

### Tarefa 10: menu enxuto para o lojista
- **Objetivo:** no máximo 5 destinos.
- **Fecha:** MF-003, MF-040.
- **Arquivos:** `frontend/src/config/features.ts`, componente de navegação (procurar o menu lateral e a doca), rotas em `App.tsx` ou equivalente.
- **Passos:** criar flags para indústria, vendas B2B, câmeras, 3D, MCP; menu do lojista: Hoje, Comprar, Produtos, Vender, Loja; mover o resto para "Mais" ou esconder por plano.
- **Aceite:** com as flags desligadas, rotas escondidas não aparecem e respondem com redirecionamento.
- **Como testar:** testes de navegação; olhar a 390 px.

```text
Prompt para o Claude Code:
Leia docs/PROPOSTA-PAINEL-3-PASSOS.md. O painel do lojista tem cerca de 15 páginas e 30 abas. Em frontend/src/config/features.ts crie flags para os módulos portal da indústria, vendas B2B (screens/vendas), câmeras, vista 3D da planta e página de desenvolvedores/MCP, todas desligadas por padrão. Ajuste a navegação para cinco destinos (Hoje, Comprar, Produtos, Vender, Loja). Rotas de módulos desligados redirecionam para Hoje. Não apague código. Escreva testes que confirmem o menu com as flags desligadas.
```

### Tarefa 11: sinais de venda no lugar de estoque teórico
- **Objetivo:** recomendações confiáveis sem estoque (D-019, D-026).
- **Fecha:** MF-019, MF-020.
- **Arquivos:** detectores em `service/opportunity/` (procurar `CapitalOpportunityDetector`), testes.
- **Passos:** detector "ruptura provável" (item de giro alto que zera venda por mais de N dias comparado ao padrão do dia da semana); detector "sem venda há X dias"; desligar oportunidades derivadas de estoque teórico.
- **Aceite:** testes com séries sintéticas; nenhuma oportunidade nova depende de estoque teórico.
- **Como testar:** `mvn test`.

```text
Prompt para o Claude Code:
O dono decidiu (docs/mercadoflow-product/DECISION_LOG.md, D-019 e D-026) que o produto não usa estoque teórico. Em backend/src/main/java/com/pdv2cloud/service/opportunity, substitua as oportunidades baseadas em estoque teórico (excesso, capital parado, compra por cobertura, ver CapitalOpportunityDetector) por dois sinais de venda: "ruptura provável" (produto de giro alto cuja venda para por mais dias do que o normal para aquele dia da semana) e "sem venda há X dias" (X configurável por categoria). Escreva testes com séries de vendas sintéticas. Não apague histórico; só pare de gerar as oportunidades antigas.
```

### Tarefa 12: origem do custo em toda decisão de preço
- **Fecha:** MF-021.
- **Arquivos:** serviços de preço e promoção, `RecommendationOrderService.java`, telas de decisão.
- **Passos:** campo de custo informado pelo lojista; usar custo da NF-e de entrada (Confere) quando houver; quando for estimado, mostrar "custo estimado" e não afirmar margem.
- **Aceite:** nenhuma decisão afirma margem sem custo real; teste.

```text
Prompt para o Claude Code:
Leia docs/PROPOSTA-DECISOES-E-INTEGRACAO.md. Todas as decisões de preço e desconto usam uma margem fixa de 25% quando não há custo. Faça: (1) permitir que o lojista informe o custo de um produto na tela do produto; (2) usar o custo vindo da NF-e de entrada (Confere) quando existir; (3) quando o custo for estimado, o texto da decisão diz "custo estimado" e não afirma respeitar margem; (4) no pedido, item sem custo conhecido mostra "sem custo" em vez de R$ 0,00. Testes para os três casos de origem do custo.
```

### Tarefa 13: teste de ponta a ponta do fluxo que vende
- **Fecha:** MF-053, MF-054.
- **Arquivos:** `qa/` (já existe pasta), workflow novo ou job novo com serviço PostgreSQL.
- **Passos:** Postgres como serviço do Actions; subir backend com RLS; Playwright faz cadastro, simula pareamento, envia nota de exemplo, espera análise, aceita decisão, gera texto do pedido.
- **Aceite:** job verde e falha quando o fluxo quebra.

```text
Prompt para o Claude Code:
Crie um teste de ponta a ponta com Playwright na pasta qa/: cadastro de loja, pareamento simulado do agente pela API, envio de uma NFC-e de exemplo para /api/v1/ingest com HMAC, disparo da análise, aceite de uma decisão de compra e geração do texto do pedido. No GitHub Actions, use PostgreSQL como serviço (sem Testcontainers, decisão D-034), aplique as migrações e os papéis de RLS (scripts/db/setup-tenant-roles.sql) e rode o teste. O job deve falhar se qualquer passo falhar.
```

### Tarefa 14: CPF do consumidor só em hash
- **Fecha:** MF-011.
- **Arquivos:** entidades e serviços que gravam CPF (procurar "cpf" no backend), migração de dados.
- **Passos:** localizar todo campo com CPF; garantir hash com sal por loja; migração que converte e apaga o valor em claro; teste.
- **Aceite:** consulta por padrão de CPF não acha nada em claro no banco de teste.

```text
Prompt para o Claude Code:
Procure no backend (entidades, migrações e serviços) todos os lugares onde o CPF do consumidor final é gravado ou lido. Garanta que ele é guardado só como hash com sal por mercado (como descrito para CustomerIntelligenceService). Se houver coluna com CPF em claro, crie uma migração que preencha o hash e apague o valor original, e ajuste o código para nunca gravar em claro. Escreva um teste que insira notas com CPF e confirme que nenhuma tabela guarda os 11 dígitos. Não registre CPF em log.
```

### Tarefa 15: aviso de análise incompleta no Gratuito
- **Fecha:** MF-025.
- **Arquivos:** `service/PlanService.java`, endpoint de status do plano, `screens/Dashboard.tsx`.
- **Aceite:** com notas rejeitadas por cota na semana, faixa aparece com quantas foram e o convite para o Essencial.

```text
Prompt para o Claude Code:
O plano Gratuito rejeita notas acima de 1.000 por semana (PlanService). Quando isso acontecer na semana corrente, mostre no topo do Painel uma faixa: "Sua análise desta semana está incompleta: X vendas ficaram de fora pelo limite do plano Gratuito", com botão para ver os planos. Exponha a contagem num endpoint já existente de status do plano ou crie um novo. Teste do backend e do componente.
```

### Tarefa 16: régua de teste e cobrança automática
- **Fecha:** MF-027, MF-029.
- **Arquivos:** serviços de billing (`service/billing/`), `AsaasWebhookController.java`, `NotificationService.java`, jobs.
- **Aceite:** teste de 14 dias inicia ao parear o agente; e-mails nos dias 1, 7, 12 e 14; nenhum fluxo pede confirmação manual de Pix.

```text
Prompt para o Claude Code:
Leia docs/PROPOSTA-ASSINATURAS.md e o código em backend/src/main/java/com/pdv2cloud/service/billing. Implemente: (1) teste de 14 dias do plano Essencial que começa quando o primeiro agente é pareado (só uma vez por CNPJ raiz); (2) e-mails pelo NotificationService nos dias 1, 7, 12 e 14; (3) ao fim do teste, sem pagamento, volta ao Gratuito sem perder dados; (4) liste e remova qualquer fluxo em que o super admin confirma pagamento à mão, trocando por confirmação via webhook do Asaas. Testes para cada transição de estado.
```

### Tarefa 17: relatório mensal "o que você ganhou"
- **Fecha:** MF-022.
- **Arquivos:** serviço novo sobre os outcomes (`/outcomes`), job mensal, PDF, e-mail.
- **Aceite:** PDF de uma página com decisões aceitas, resultado medido e total em reais; enviado no dia 1.

```text
Prompt para o Claude Code:
O backend já mede o resultado de cada decisão aceita (RecommendationOutcome e OutcomeEvaluationJob). Crie um relatório mensal por loja: quantas decisões foram aceitas, resultado medido de cada uma e o total estimado em reais, com aviso claro quando o número for estimado. Gere um PDF de uma página e envie por e-mail ao dono no dia 1 de cada mês; mostre o mesmo resumo numa tela "Resultados". Testes do cálculo com dados sintéticos.
```

### Tarefa 18: push do resumo diário
- **Fecha:** MF-023, MF-070.
- **Arquivos:** backend (Web Push com chaves VAPID em variáveis de ambiente), service worker no frontend, plugin de push no app Gestão (Capacitor).
- **Aceite:** opt-in na tela Loja; push diário às 7h com as 3 decisões do dia; funciona na web e no Android.

```text
Prompt para o Claude Code:
O dono decidiu que notificação é só push (DECISION_LOG D-020). Implemente Web Push no backend (biblioteca Java de web push, chaves VAPID lidas de variáveis de ambiente VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY, sem valor no código), tabela de inscrições com RLS, opt-in na tela Loja, e um job diário às 7h (horário de Brasília) que manda as 3 decisões mais valiosas do dia. No app Gestão (Capacitor, ver frontend/src/lib/nativeApp.ts), use o plugin de push nativo. Testes do job e do envio simulado.
```

### Tarefa 19: isolamento nas rotas novas e MCP só leitura
- **Fecha:** MF-042, MF-043.
- **Arquivos:** `McpController.java`, `MarketCommerceController.java`, `SellerPortalController.java`, `IndustryPortalController.java`, testes.
- **Aceite:** suíte com usuário de outra loja recebendo 404 em todas as rotas; MCP recusa escrita.

```text
Prompt para o Claude Code:
Escreva testes de isolamento entre mercados para as rotas de McpController, MarketCommerceController, SellerPortalController e IndustryPortalController: um usuário do mercado A nunca lê nem altera dados do mercado B (resposta 404, igual a id inexistente). Confirme que o MCP só expõe leitura e registra cada acesso. Corrija o que falhar. Rode mvn test.
```

### Tarefa 20: monitoramento externo e saúde do agente para o suporte
- **Fecha:** MF-050, MF-065.
- **Arquivos:** workflow agendado ou serviço externo; tela no super admin com último envio de cada agente.
- **Aceite:** alerta quando `/health` falha 3 vezes; tela lista agentes sem envio há mais de 24 h.

```text
Prompt para o Claude Code:
(1) Crie um workflow agendado no GitHub Actions a cada 10 minutos que chama https://mercadoflow.com/health e abre uma issue se falhar 3 vezes seguidas (fecha quando voltar). (2) No super admin, crie uma tela "Saúde dos agentes" com cada mercado, último envio, quantidade de notas nas últimas 24 h e últimos erros de ingestão, destacando os agentes sem envio há mais de 24 horas. Testes do endpoint.
```

---

## 10. Métricas de sucesso

| Métrica | Como medir | Meta Fase 1 | Meta Fase 2 |
|---|---|---|---|
| Lojas com agente ou Bipae conectado | eventos `agent_paired` | 10 | 40 |
| Tempo até a primeira análise | `first_analysis` menos cadastro | menos de 24 h | menos de 6 h |
| Ativação (1º pedido compartilhado em 14 dias) | `order_shared` | 50% das conectadas | 60% |
| Uso semanal | lojas com `daily_open` em 3 ou mais dias por semana | 60% | 70% |
| Conversão do teste | pagantes / testes encerrados | 15% | 25% |
| Cancelamento mensal | assinaturas canceladas / ativas | abaixo de 8% | abaixo de 5% |
| Receita recorrente mensal | Asaas | R$ 1.000 | R$ 6.000 |
| Ganho medido por loja | relatório mensal | relatado em 100% das lojas pagantes | mediana acima de 3 vezes a mensalidade |

---

## 11. Riscos, dependências e decisões do Charles

**O que só o Charles pode fazer:**
1. **Renovar `mercadoflow.com` até 18/12/2026.**
2. Autorizar o push dos commits do piloto (6ef1dee e 98fa6ad).
3. Decidir a arquitetura de marcas: Bipae (PDV), MercadoFlow (análise) e o nome do app de conferência (hoje "Bipaê").
4. Decidir se vale consultar o titular de `mercadoflow.com.br`.
5. Certificado de assinatura de código para o instalador Windows (compra e conta).
6. Conta de desenvolvedor Apple para o app Gestão no iOS.
7. Preços finais, desconto do pacote Bipae, comissão de revenda.
8. Escolher e convidar as 5 a 10 lojas do piloto.
9. **Crawler e InfoPrice.** O dono já aceitou a base legal do crawler de supermercados (D-008). A extração de produtos do InfoPrice com e-mail e senha de uma conta é outro caso: pode violar os termos daquele serviço. Recomendo validar com advogado ou remover o script.
10. Revisão jurídica de termos, privacidade e contrato de operador (dado de consumidor).
11. Chaves e segredos novos (VAPID, provedor oficial de WhatsApp se adotar, chave SSH de deploy) postos direto no servidor e no GitHub.

**Riscos:**
- Escopo continuar crescendo antes de ter clientes (o maior risco do produto).
- Dependência de uma VPS compartilhada com outros apps (render de vídeo e crawler competem por CPU).
- Agente Windows: antivírus e SmartScreen; PDVs que não gravam o XML em pasta.
- Concorrência de gigantes (Neogrid, Scanntech, TOTVS) descendo para o pequeno.
- Custo de IA e de WhatsApp oficial subindo; manter IA opcional (D-005).

---

## 12. Fontes

Consultadas entre 11 e 13/12/2026 (a data exata de leitura vem anotada pela ferramenta quando é cópia armazenada).

- https://centraldovarejo.com.br/varejo-alimentar-brasileiro-faturou-r-114-trilhao-em-2025-aponta-ranking-abras-2026/?amp=1 (lido em 12/12/2026)
- https://www.opovo.com.br/noticias/economia/2026/01/12/christiane-cruz-da-neogrid-supermercados-tem-rs-6-bilhoes-imobilizados-em-itens-de-baixo-giro.html (lido em 11/12/2026)
- https://braziljournal.com/brands/como-a-scanntech-potencializa-resultados-no-varejo-na-industria-e-nos-distribuidores/ (lido em 12/12/2026)
- https://www.supervarejo.com.br/tecnologia/neogrid-conclui-aquisicao-das-marcas-horus-e-predify (13/12/2026)
- https://www.senior.com.br/noticias/supermercado-starter (13/12/2026)
- https://hackceleration.com/pt/labs/melhor/erp-para-pequenas-industrias (lido em 12/12/2026)
- https://mercadoeconsumo.com.br/20/06/2026/tecnologia/smartstore-cria-consultor-de-varejo-com-ia-e-aumenta-a-receita/amp/ (13/12/2026)
- https://startupi.com.br/startup-que-oferece-marketplace-para-pequenos-mercados-recebe-aporte-de-r-53-milhoes/ (13/12/2026)
- https://startups.com.br/negocios/rodada-de-investimento/mob2con-levanta-r-5-mi-para-reduzir-ruptura-no-varejo/ (13/12/2026, só título do resultado de busca)
- https://www.asaas.com/c/xmr2q0pl8dy6qgpk (13/12/2026)
- https://inteligenciasetorial.com.br/software-de-gestao-de-compras-preco/ (13/12/2026)
- https://www.omie.com.br/blog/sistema-para-mercados-saiba-como-escolher-o-melhor/ (lido em 27/10/2026, cópia armazenada)
- https://www.totvs.com/varejo/ (13/12/2026, só resultado de busca)
- https://www.rdstation.com/nova-precificacao-meta-2026/ (lido em 12/12/2026)
- Conferência de domínios: ferramenta de disponibilidade do Hostinger, 13/12/2026.
- Documentos internos do repositório: `docs/mercadoflow-product/*.md`, `docs/PROPOSTA-*.md`, `docs/AUDITORIA-EXPERIENCIA-E-PLANO.md`, `docs/INTEGRACAO-BIPAE.md`, `docs/APPS-NATIVOS.md`, `docs/MAPA-DA-LOJA-E-CAMERAS.md`.
- Contexto FUSE: `27-planos-de-produto/_contexto/mercadoflow2.md`.
