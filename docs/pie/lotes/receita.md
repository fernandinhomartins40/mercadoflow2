# Lote PIE: proteção de receita (Motor C §5.2 e custos de IA §5.5)

Data: 22/10/2026. Escopo: backend Spring Boot (`backend/`). Tudo aqui saiu de análise estática do código e de testes unitários (Mockito/JUnit) rodados numa cópia local. **Não acessei a VPS, o Asaas nem o Stripe, e não simulei nenhuma cobrança.** Onde está escrito "comprovado", a prova é o arquivo:linha indicado ou o teste citado. Nenhum resultado foi observado em produção.

**Resultado da suíte (cópia em scratchpad/rec, `mvn -B -q test`):** 432 testes, 0 falhas, 0 erros. A linha de base era 406. Os 26 testes a mais vêm dos 17 deste lote e dos testes que outros agentes adicionaram ao mesmo tempo (`JwtAuthenticationFilterTest`, `DailyAggregationJobTest`).

---

## (a) Mapa do fluxo: identidade → tenant → plano → pagamento → autorização → contabilização → auditoria

| Etapa | Onde | Observação |
|---|---|---|
| Identidade | `security/JwtAuthenticationFilter.java` (login recusado quando `AccessPolicy.canLogin` é falso, já corrigido antes deste lote); chaves MCP em `service/ai/mcp/McpKeyService.resolve`; agente do PDV em `AgentPrincipal`; parceiro em `PartnerPrincipal` | A chave MCP não passava por nenhuma checagem de estado da conta (corrigido em REC-03). |
| Tenant | `security/TenantAccessFilter.java` (marketId da URL igual ao do token; RLS via `TenantContext`) | A conta RESTRICTED fica só leitura (402), exceto `billing\|subscription\|notifications\|ai-credits\|confere`. |
| Estado da conta | `service/billing/AccessPolicy.java` (fonte única: ACTIVE, TRIAL, PAST_DUE, RESTRICTED, PENDING, SUSPENDED, CANCELLED, EXPIRED, disabled). Novo: `evaluate(...)` e `allowsPaidUse(...)` | Os jobs e o portão da IA agora consultam esta regra. |
| Assinatura | `service/billing/SubscriptionService.java` (a tabela `subscriptions` espelha `markets.plan_type/billing_status`); o ciclo diário roda em `job/BillingLifecycleJob` → `runLifecycle` (fim do teste → Grátis; carência → RESTRICTED; RESTRICTED por N dias → Grátis; cancelamento no fim do período; fim da pausa) | `effectivePlan`: TRIAL usa o plano testado; RESTRICTED e PAUSED usam o Grátis; **SUSPENDED, PENDING e CANCELLED mantêm o plano pago** (ver D-04). |
| Plano e recursos | `service/billing/Entitlements.java` (catálogo `plan_features`, V74); `service/PlanService.java` (limites da rede, `canUse*`, `forecastHorizonDays`, `clampWindow`, `purchaseBudgetCap`, `canSeeOpportunityType`) | O que cada recurso faz e onde é checado está na seção 1 abaixo. |
| Pagamento | Asaas: `service/billing/AsaasService.checkout` (preço vem de `PlanCatalogService` no servidor) e `AsaasWebhookService.handle`. Stripe: `controller/StripeWebhookController`, `service/StripeService.syncSubscription`. Créditos de IA: `AiWalletService.createPixOrder`. Confere: `ConfereService.createPixOrder/createStripeOrder`. Indústria: `service/industry/IndustryBillingService` | Todos os valores cobrados vêm do servidor. O cliente só envia `planId` ou `plan`. |
| Autorização da operação | Controllers checam `PlanService.canUse*`; a IA passa por `service/ai/platform/AiGate.decide` (estado da conta, interruptor geral, piloto, chave, teto diário, créditos e teto mensal); os agentes passam por `AgentRunner` (`copilot_agents`, `copilot_autonomy`); o WhatsApp por `WhatsAppChannel.notify` (`copilot_whatsapp`) e pelo AiGate; o chat por `DataChatService` (`copilot_questions`) | |
| Contabilização | IA: `AiWalletService.debit` (UPDATE atômico `where included_balance + balance >= :c`) e `ai_ledger`. Confere: `ConfereService.credit` (UPDATE `where balance + :d >= 0`, mais o CHECK `balance >= 0` da V58) e `confere_ledger`. Notas: `PlanService.recordIngested` | |
| Auditoria | `SubscriptionEventService` (troca de plano e de estado), `plan_feature_changes`, `billing_webhook_events` (idempotência do Asaas), `stripe_processed_events`, `billing_payments`, `billing_exceptions` (fila de estornos e contestações) | |

### 1. Recursos pagos e onde o servidor os checa

| Recurso (`plan_features`) | Checagem no servidor | Situação |
|---|---|---|
| `forecast_days` | `MarketController.java:390` → `PlanService.forecastHorizonDays` | OK |
| `network_intelligence` | `NetworkIntelligenceController.java:59-137` (todas as rotas) | OK |
| `customer_intelligence` | `IntelligenceCenterController` `/customers`, `/customers/repurchase` | OK |
| `price_simulation` | `PriceSimulationController.java:79` | OK |
| `full_outcomes` | `OpportunityController` `/outcomes` (lista decisão a decisão) | OK. `/outcomes/forecast-accuracy` não tem checagem (ver D-05). |
| `data_export` | `DataExportController` (3 CSVs) | OK. O MCP não é coberto (ver D-06). |
| `copilot_questions` | `DataChatService.java:190` | OK |
| `copilot_agents` / `copilot_autonomy` | `AgentRunner.java:96-97`, `CopilotSettingsService.java:105` | OK. O job rodava para conta cancelada com plano pago (REC-02, corrigido). |
| `copilot_whatsapp` | `WhatsAppChannel.java:105`, `CopilotSettingsService.java:234` | OK |
| `ai_monthly_credits` | `AiWalletService.refreshIncluded` | OK. A conta cancelada continua recebendo créditos do mês (ver D-04). |
| Tipos de oportunidade pagos (`PAID_OPPORTUNITY_TYPES`) | `OpportunityController.list` | **Faltava** em `/explain`, `/recommendations` e `/intelligence/feed` (REC-07, corrigido). |
| Limites: PDV, usuário, loja | PDV: `PDVController.java:101` → `canAddPdv`. Usuário: `TeamService.requireSeat` (convite, aceite, reativação). Loja: só o superadmin vincula filial (`SubscriptionAdminService.attachBranch`); `canAddBranch` não é chamado em lugar nenhum (exceção administrativa, ver R-05) | OK para o autoatendimento. |

---

## (b) Achados

| ID | Problema comprovado | Evidência | Impacto | Prob. | Prio. | Correção | Teste de aceite | Estado |
|---|---|---|---|---|---|---|---|---|
| REC-01 | Trocar de plano tirava a conta da inadimplência sem pagamento. `POST /billing/checkout` (liberado para conta RESTRICTED) com assinatura Asaas existente chamava `paymentConfirmed`, que grava `status='ACTIVE'` e zera `past_due_since` e `restricted_since`. | `BillingController.java:89-92` (antes); `SubscriptionService.paymentConfirmed:153-158`; `AsaasService.checkout:176-197` (`paying` inclui PAST_DUE e RESTRICTED); `TenantAccessFilter` RESTRICTED_ALLOWED inclui `billing` | Cliente inadimplente volta a ACTIVE com tudo liberado sem pagar, e o ciclo de restrição recomeça do zero | Alta (basta escolher outro plano na tela) | **P0** | Novo `SubscriptionService.changePlan` muda só `plan_code`; `BillingController` passa a usá-lo | `RevenueProtectionTest.trocaDePlanoNaoTiraContaDaRestricao` | Corrigido |
| REC-02 | Jobs e IA gastavam recurso pago com conta cancelada, suspensa, pendente ou vencida. `AiGate.restricted` só bloqueava RESTRICTED; `CopilotAgentsJob`, `CopilotBriefJob` e `WeeklyDigestJob` usam `findAllActive` (só `is_active`), e `applyAndRecord` grava `is_active=true` em toda transição. Como `effectivePlan` de CANCELLED e SUSPENDED mantém o plano pago, rodavam agentes (Jev), autonomia, WhatsApp (custo Meta) e o comentário de IA do resumo da semana. | `AiGate.java` (antes, l. ~96-103); `CopilotAgentsJob.java:42`; `MarketRepository.findAllActive`; `SubscriptionService.applyAndRecord` (`setIsActive(true)`), `effectivePlan` | Custo de IA e WhatsApp sem receita; ação autônoma em conta encerrada | Média | **P1** | `AccessPolicy.allowsPaidUse/evaluate`; `AiGate.restricted` usa a regra (cobre chat, WhatsApp, Jev, resumo, voz); `CopilotAgentsJob` pula quem não pode gastar; o resumo do dia e o da semana pulam quem não pode entrar (RESTRICTED continua recebendo o resumo de texto) | `AiGateAccountStateTest` (3), `CopilotAgentsJobTest`, `RevenueProtectionTest.contaQueNaoEntra…`, `contaEmDia…` | Corrigido |
| REC-03 | Chave MCP de loja cancelada, suspensa, pendente, vencida ou desativada continuava lendo os dados da loja. `resolve` só verificava se a chave estava revogada. | `McpKeyService.resolve` (antes); `McpController.rpc` | Acesso a dados depois do encerramento; contorna o bloqueio de login já corrigido | Média | **P1** | `resolve` exige `AccessPolicy.evaluate(...).canLogin()` (RESTRICTED segue lendo, como no painel) | `McpKeyAccountStateTest` (2) | Corrigido |
| REC-04 | Corrida na leitura paga do Confere/Bipaê: o saldo era conferido antes, o Meu Danfe (pago por nós) era chamado, a nota era gravada e só depois vinha o débito. Com saldo 1, duas leituras simultâneas passavam; o segundo débito falhava, mas a nota já estava gravada e as próximas leituras dela saíam como "SAVED", de graça. | `ConfereService.read` (antes, l. ~232-255); `read` não é transacional | Leitura de graça e chamada paga duplicada | Baixa/Média | **P2** | O crédito é reservado com UPDATE condicionado antes da chamada; se algo falha, o `finally` devolve (+1, `REFUND`, tipo já previsto na V58) | `ConfereReadChargeTest` (2) | Corrigido |
| REC-05 | Aviso do Asaas fora de ordem: `PAYMENT_OVERDUE` de uma fatura que já tinha recebido `PAYMENT_CONFIRMED` colocava a conta ACTIVE em PAST_DUE e, depois da carência, em RESTRICTED. | `AsaasWebhookService.handle` (bloco PAYMENT_OVERDUE); `billing_payments` é gravado na confirmação | Cliente que pagou fica restrito por engano (risco de cancelamento e suporte) | Baixa | **P2** | Ignora o vencimento quando `billing_payments` já tem aquele `payment_id` | `RevenueProtectionTest.vencimentoDeFaturaJaPaga…`, `vencimentoDeFaturaNaoPaga…` | Corrigido |
| REC-06 | Pausar e retomar no dia seguinte dava meses de plano sem cobrança. A pausa empurra `current_period_end` e o vencimento no Asaas em +1 ou +2 meses; `resume` voltava a ACTIVE sem recuar nada. Repetindo, a cobrança era adiada sem fim. | `MySubscriptionController.pause/resume`; `SubscriptionService.pause:272-289`, `resume` (antes) | Até 2 meses grátis por ciclo, sem limite de repetições | Média | **P1** | Retomada antecipada recua o período pelo tempo de pausa não usado (nunca para antes de hoje) e reagenda o Asaas antes de retomar. Segue a regra escrita no código: "o fim do período pago anda junto com a pausa". | `RevenueProtectionTest.retomadaAntesDoFim…`, `pausaQueTerminouNoDia…`, `retomadaNuncaRecua…` | Corrigido (a chamada real ao Asaas não foi testada; ver R-01) |
| REC-07 | Conteúdo dos tipos pagos (PRODUTO_TRACIONADOR, OPORTUNIDADE_DE_COMBO) chegava ao plano Grátis por três caminhos: `POST /opportunities/{id}/explain` (gasta IA), `GET /opportunities/recommendations` (a recomendação de promoção do tracionador vinha completa) e `GET /intelligence/feed`. | `OpportunityController` explain e recommendations (antes); `RecommendationEngine.java:134`; `IntelligenceCenterService.java:144,207` | Recurso pago entregue de graça, contornando o feed filtrado | Alta (é a própria tela) | **P1** | Os três caminhos aplicam `planService.canSeeOpportunityType` (regra já usada em `list`); o resumo do feed continua contando o que ficou de fora | Não há teste unitário: o controller depende de muitos beans. A cobertura é indireta pelo `PlanGatingTest`, que já testa a regra. | Corrigido (falta teste de controller) |
| REC-08 | Estorno e contestação no Asaas só geram alerta: os créditos de IA ou Confere já creditados continuam com o cliente e a assinatura não muda. | `AsaasWebhookService.handle` bloco PAYMENT_REFUNDED/CHARGEBACK → `insights.exception` | Crédito fica com quem estornou; acesso pago continua | Baixa | P2 | Não corrigido (regra comercial) → D-01 | n/a | Decisão pendente |
| REC-09 | Stripe: assinatura verificada (`Webhook.constructEvent`) e idempotência por `event.id`. Mas (1) a checagem de duplicado e o registro não são atômicos (dois reenvios simultâneos processam duas vezes; os efeitos são idempotentes ou condicionais); (2) eventos de assinatura fora de ordem: um `subscription.updated` antigo (active) chegando depois do `deleted` reativa o plano via `paymentConfirmed`. | `StripeWebhookController.handle/process`; `StripeService.syncSubscription:315-346` | Plano reativado sem pagamento (raro) | Baixa | P2 | Não corrigido: a correção segura é buscar a assinatura atual no Stripe antes de sincronizar (chamada externa que não pude testar) ou guardar o `event.created` mais recente por mercado (exige migração) | n/a | Risco residual (R-02) |
| REC-10 | O teto mensal de IA não é atômico: `canSpend` confere o teto e depois `debit` só garante saldo ≥ 0. Chamadas simultâneas podem passar um pouco do teto do mês. O saldo nunca fica negativo. | `AiWalletService.canSpend/debit` | Pequeno estouro do teto mensal | Baixa | P3 | Não corrigido (o teto é uma proteção de uso, não de cobrança) | n/a | Risco residual (R-03) |
| REC-11 | `Entitlements.fallbackBool` libera (`default -> true`) qualquer chave que falte no catálogo e não esteja na lista de reserva. | `Entitlements.java` `fallbackBool` | Recurso novo sem linha no catálogo sai liberado para todos os planos | Baixa | P3 | Não corrigido (decisão de desenho: "para nada sumir") → D-07 | n/a | Decisão pendente |

Verificado e sem problema:
- Preço sempre calculado no servidor: plano em `AsaasService.checkout:163` (catálogo), pacote de IA em `AiWalletService.createPixOrder` (ai_plans), Confere em `ConfereService.plan` (confere_plans), Stripe do Confere em `ConfereController.createOrder` (`plan.priceCents()`).
- Crédito de pedido pago é dado uma vez só (`update ... where status='PENDING' returning`).
- O débito de IA é atômico.
- Fatura vencida da indústria não sobrescreve fatura paga (`markOverdue ... where status='ABERTA'`).
- O acesso da indústria exige empresa ATIVA e contrato ATIVO (`IndustryAccessService`).
- A API de parceiros exige consentimento por escopo (`TenantAccessFilter`).

---

## (c) Matriz de cenários negativos

| Cenário | Login/painel | IA da plataforma (chat, WhatsApp, Jev, resumo) | Agentes e autonomia (job) | Chave MCP | Recursos do plano | Prova |
|---|---|---|---|---|---|---|
| Expirada (`access_expires_at` no passado) | Recusado | Bloqueada (novo) | Não roda (novo) | Recusada (novo) | n/a | `AccessPolicyTest`; `AiGateAccountStateTest.vencidaOuDesativada…`; `RevenueProtectionTest.contaQueNaoEntra…` |
| Cancelada (CANCELLED) | Recusado | Bloqueada (novo) | Não roda (novo) | Recusada (novo) | O plano pago continua em `plan_type` (D-04) | `AiGateAccountStateTest.canceladaSuspensaPendente…`; `CopilotAgentsJobTest`; `McpKeyAccountStateTest` |
| Cancelada no fim do período (`cancel_at_period_end`) | Permitido até o fim; depois o ciclo volta ao Grátis | Permitida até o fim | Roda | Válida | Plano pago até o fim | `SubscriptionService.runLifecycle` (análise estática) |
| Inadimplente na carência (PAST_DUE) | Permitido | Permitida | Roda | Válida | Plano pago | `RevenueProtectionTest.contaEmDia…` |
| Inadimplente além da carência (RESTRICTED) | Só leitura (402 em escrita) | Bloqueada | Não roda | Válida (só leitura) | Grátis (`effectivePlan`) | `TenantAccessFilterTest`; `AiGateAccountStateTest`; `CopilotAgentsJobTest` |
| RESTRICTED troca de plano | Continua RESTRICTED (novo) | n/a | n/a | n/a | n/a | `RevenueProtectionTest.trocaDePlanoNaoTiraContaDaRestricao` |
| Teste grátis (TRIAL) | Permitido | Permitida | Roda | Válida | Plano testado; uma vez por conta (`trial_used`) | `SubscriptionService.startTrial`; `RevenueProtectionTest.contaEmDia…` |
| Fim do teste | Volta ao Grátis no ciclo diário | Conforme o Grátis | `copilot_agents` desligado no Grátis | Válida | Grátis | `runLifecycle` (estático) |
| Pausada (PAUSED) e retomada antes do fim | Permitido | Permitida | Conforme o plano | Válida | Grátis na pausa; o período recua o que sobrou (novo) | `RevenueProtectionTest.retomada…` (3) |
| Reembolsada (PAYMENT_REFUNDED) | Sem mudança | Créditos mantidos | Sem mudança | Sem mudança | Sem mudança; só alerta em `billing_exceptions` | `AsaasWebhookService.handle` (estático) → D-01 |
| Contestada (CHARGEBACK) | Igual ao reembolso | Igual | Igual | Igual | Igual | Igual → D-01 |
| Sem créditos de IA | n/a | Bloqueada (NO_CREDITS); o débito nunca deixa negativo | O Jev cai na regra fixa | n/a | n/a | `AiPlatformTest.semCreditosNaoUsa`; `AiWalletService.debit` |
| Sem leituras no Confere | n/a | n/a | n/a | n/a | Leitura recusada sem chamar o Meu Danfe (novo) | `ConfereReadChargeTest.semSaldoNaHoraDoDebito…` |
| Downgrade (Profissional → Essencial ou Grátis) | n/a | Os créditos inclusos já dados no mês ficam (`greatest(included_granted, :a)`) | `copilot_autonomy` desliga na hora (Entitlements) | n/a | Os limites caem na hora; adicional não pode cair abaixo do uso (`AddonService`) | Estático; `EntitlementsTest`, `PlanGatingTest` |
| Upgrade com assinatura Asaas | n/a | Complemento de créditos no mês | Liberado na hora | n/a | Liberado antes do pagamento da diferença (D-02) | Estático |
| Exceção administrativa (cortesia, limites negociados, `is_unlimited`) | n/a | n/a | n/a | n/a | `courtesy` com fim agendado; overrides por mercado; conta ilimitada | `SubscriptionService.courtesy`, `PlanService.limitsFor` (estático) |

---

## (d) Decisões pendentes para o dono do produto

- **D-01 Estorno e contestação:** hoje só geram alerta. Decidir se o estorno de um pacote de IA ou Confere deve tirar os créditos ainda não usados (o saldo não pode ficar negativo; o já gasto vira perda), e se o estorno da assinatura deve colocar a conta em PAST_DUE ou RESTRICTED.
- **D-02 Upgrade imediato:** a troca de plano no Asaas libera o plano novo na hora e só ajusta o valor das faturas em aberto (`updatePendingPayments`). Decidir se o upgrade espera o pagamento ou cobra o proporcional. Também decidir se uma conta RESTRICTED pode fazer **downgrade** e com isso reduzir o valor da fatura vencida (hoje pode).
- **D-03 Pausa:** a correção REC-06 recua o período quando o cliente retoma antes. Confirmar essa leitura da regra. Avaliar também um limite de pausas por ano.
- **D-04 Conta CANCELLED ou SUSPENDED mantém o plano pago** (`effectivePlan`) e continua recebendo créditos mensais de IA (`refreshIncluded`), agora sem poder usá-los. Além disso, `applyAndRecord` grava `is_active=true` em toda transição, então um aviso de pagamento reativa uma loja que o superadmin tinha desativado. Decidir se isso é intencional ("pagou, volta").
- **D-05 `/outcomes/forecast-accuracy`** (lista dos produtos em que a previsão mais erra) não tem checagem de plano. O comentário em `/outcomes` diz que o Essencial vê o resumo da acurácia, mas não diz nada sobre o detalhe por produto.
- **D-06 MCP:** não existe recurso de plano para o MCP. O rótulo de `data_export` é "Exportação de dados e integração". Decidir se as chaves MCP exigem `data_export` (hoje qualquer plano, inclusive o Grátis, cria chave e consulta).
- **D-07 Reserva do catálogo:** recurso sem linha em `plan_features` fica liberado por padrão. Decidir se o padrão deve ser negar.
- **D-08 Conta cancelada e o Confere:** o parceiro (Bipaê) e o painel continuam lendo notas com créditos já comprados. Decidir se isso vale depois do encerramento.

## (e) Riscos residuais

- **R-01** O reagendamento no Asaas ao retomar a pausa (`MySubscriptionController.resume`) não foi testado contra o Asaas real (era proibido acessá-lo). Se a chamada falhar, a retomada não acontece e o cliente pode tentar de novo. Validar no sandbox.
- **R-02** Stripe: eventos de assinatura fora de ordem e idempotência não atômica (REC-09).
- **R-03** O teto mensal de IA pode ser ultrapassado um pouco por chamadas simultâneas (REC-10).
- **R-04** O `PAYMENT_CONFIRMED` de uma fatura antiga chegando depois do `OVERDUE` da fatura seguinte tira a conta do atraso. Não há ordenação por fatura.
- **R-05** `PlanService.canAddBranch` não é usado: filial só entra pelo superadmin, sem checar o limite. É uma exceção administrativa, mas fica sem trava.
- **R-06** REC-07 não tem teste de controller. Também ficaram sem filtro a rota `/recommendations/history`, de decisões já tomadas (que podem vir de um período de teste), e as rotas `decide/order/undo` por id de recomendação (o id deixou de ser listado, mas não é recusado se for informado).
- **R-07** O Jev do `AgentRunner.judge` registra custo sem debitar créditos (o custo é da plataforma, limitado pelo teto diário). Isso é intencional segundo o comentário, mas está fora do controle de cota por mercado.

## Arquivos alterados neste lote

- `backend/src/main/java/com/pdv2cloud/service/billing/AccessPolicy.java` (`evaluate`, `allowsPaidUse`)
- `backend/src/main/java/com/pdv2cloud/service/billing/SubscriptionService.java` (`changePlan`, `earlyResumePeriodEnd`, `resume`)
- `backend/src/main/java/com/pdv2cloud/service/billing/AsaasWebhookService.java` (`alreadyPaid`)
- `backend/src/main/java/com/pdv2cloud/controller/BillingController.java` (troca de plano)
- `backend/src/main/java/com/pdv2cloud/controller/MySubscriptionController.java` (retomada)
- `backend/src/main/java/com/pdv2cloud/service/ai/platform/AiGate.java` (`restricted`)
- `backend/src/main/java/com/pdv2cloud/service/ai/mcp/McpKeyService.java` (`resolve`)
- `backend/src/main/java/com/pdv2cloud/service/confere/ConfereService.java` (`read`)
- `backend/src/main/java/com/pdv2cloud/job/CopilotAgentsJob.java`, `CopilotBriefJob.java`, `WeeklyDigestJob.java`
- `backend/src/main/java/com/pdv2cloud/controller/OpportunityController.java`, `IntelligenceCenterController.java` (tipos pagos)
- Testes novos (17): `service/billing/RevenueProtectionTest` (9), `service/ai/platform/AiGateAccountStateTest` (3), `service/ai/mcp/McpKeyAccountStateTest` (2), `service/confere/ConfereReadChargeTest` (2), `job/CopilotAgentsJobTest` (1)

---

## Lote 2 (22/10/2026)

### SEC-E: RLS nas 8 tabelas com `market_id` sem política

Migration nova e aditiva: `backend/src/main/resources/db/migration/V99__rls_remaining_market_tables.sql`. Segue a regra das políticas atuais (V43/V44): `tenant_isolation FOR ALL` com `USING` e `WITH CHECK` iguais; `app.is_admin = 'true'` (superadmin, ADMIN e `TenantContext.runAsSystem`) vê tudo; a sessão da loja vê e grava só o próprio `market_id`; onde a coluna aceita NULL, a linha sem dono continua permitida (`OR market_id IS NULL`), como a V44 faz.

**A V99 não foi executada:** não há banco local e a suíte de testes não roda migrations. A sintaxe foi conferida lendo e comparando com os blocos `DO $$ ... format(...)` da V43, V44 e V94. Antes do deploy, rodar num banco de homologação e, depois, conferir em produção com `select relname, relrowsecurity from pg_class where relname in (...)`.

Variáveis de sessão: `TenantAwareDataSource` grava `app.current_market` e `app.is_admin` quando pega a conexão. Isso tem uma consequência: dentro de um `@Transactional`, um `runAsSystem` interno **não** muda a sessão, porque a conexão já foi pega antes. Por isso, cada caminho abaixo foi conferido também pelo contexto em que a transação começa. Jobs: `docker-compose.vps.yml` põe o `mercadoflow-cron` com `DATABASE_USER=${POSTGRES_USER}` (dona do schema, fora do RLS), e todo `@Scheduled` está em `job/` com `jobs.enabled`, ligado só nesse contêiner.

| Tabela | `market_id` | Situação | Caminhos de acesso conferidos |
|---|---|---|---|
| `ai_pilot_markets` | NOT NULL | Incluída | Listar, incluir e remover: `SuperAdminAiController` (`hasRole('SUPER_ADMIN')`, bypass). `AiGate.decide → isPilot(marketId)`: chat, voz e explicação rodam na sessão da própria loja (o `TenantAccessFilter` só deixa a loja abrir o próprio `marketId`). Agentes, resumo e Jev rodam em `runAsSystem`. WhatsApp de entrada roda em `runAsSystem`. |
| `billing_exceptions` | anulável | Incluída | `BillingInsightsService.exception`: a partir do webhook do Asaas (`AsaasWebhookController` → `runAsSystem`) e de `AsaasService` NFSE_CONFIG. Este último grava `market_id = NULL` e passa pela cláusula de NULL. Listar, resolver e ver a ficha da conta: `SuperAdminBillingController` (SUPER_ADMIN). |
| `billing_payments` | anulável | Incluída | `recordPayment` e `alreadyPaid`: só no webhook do Asaas (`runAsSystem`). Receita e ficha da conta: `SuperAdminBillingController`. |
| `commerce_campaign_targets` | NOT NULL | Incluída | Só em `CommerceCampaignService` (`get`, `save`, `reach`), chamado pelo `SellerPortalController` sempre por `sys(...)` = `runAsSystem`. A caixa de entrada da loja (`inbox`, `seen`, `refuse`) não lê esta tabela. |
| `commerce_price_list_markets` | NOT NULL | Incluída | Portal de vendas (`priceLists`, `savePriceList`, `deletePriceList`) em `runAsSystem`. Lado da loja: `priceBook` faz `exists(... lm.market_id = :m)`, com `:m` = loja da sessão (`MarketCommerceController`, rota `/markets/{marketId}`), e a linha da própria loja continua visível. A versão de rede (`setConsent` e `setReceiveCampaigns` com `network`) roda em `runAsSystem`. |
| `ownership_transfers` | NOT NULL | Incluída | `TeamController.run` faz todo o trabalho dentro de `runAsSystem`, inclusive o início da transação. `MyAccountController` (`pendingFor` e `decideTransfer`) também usa `runAsSystem`. Não há outro acesso. |
| `partner_connect_requests` | anulável | Incluída | Criar e consultar (`FirstPartyApiController`, parceiro): `runAsSystem`, fora de transação. Aprovar e recusar: `MarketIntegrationController` (`/markets/{id}`), `@Transactional` aberto na sessão da loja. O pedido pendente tem `market_id NULL` (visível pela cláusula de NULL), a aprovação grava `market_id = id da rota` = loja da sessão (passa no `WITH CHECK`), e a recusa mantém NULL. É a mesma condição que o `insert` em `partner_market_links` (que já tem RLS) exige na mesma transação. Conferido também com a mudança SEG-10 de outro agente, em que o UPDATE vem antes do `link`. |
| `partner_idempotency` | NOT NULL | Incluída | `PartnerApiController`: ler, limpar e gravar, tudo em `runAsSystem` e sem transação no controller. `SuperAdminPartnerController.list`: `runAsSystem`. |

**Nenhuma tabela ficou de fora:** não achei caminho que rode na role da aplicação sem tenant e sem modo sistema. Fora do repositório Java não há referência às 8 tabelas (busca no repositório inteiro). O Bipaê fala com a API por HTTP.

Riscos residuais:
- A cláusula `market_id IS NULL` (padrão da V44) deixa uma sessão de loja ler linhas sem dono de `billing_exceptions`, `billing_payments` e `partner_connect_requests`. Nenhuma consulta do lado da loja lê essas tabelas sem filtrar pelo próprio mercado, mas a defesa ali é o código, não o banco.
- `pdv2cloud_app` com login habilitado e sem uso (outra parte do SEC-E) não foi tratado: exige aprovação.

### REC-07 (resto): histórico e ações por id de recomendação

- `PlanService.canSeeRecommendation(limits, recommendation)`: segue `canSeeOpportunityType` pelo tipo da oportunidade de origem. Recomendação sem oportunidade fica visível.
- `OpportunityController`:
  - `GET /recommendations/history` passa a filtrar pelo plano;
  - `GET /recommendations` usa o mesmo método;
  - `POST /recommendations/{id}/decide`, `/order` e `/undo` chamam `assertRecommendationVisible`. Se a recomendação existe e é de tipo pago fora do plano, a resposta é 404 ("Recomendação não encontrada"), como o `explain` já faz. Se não existe, o fluxo segue como antes.
- `RecommendationRepository.findWithOpportunity` (`join fetch`): o tipo é lido sem depender de carga preguiçosa fora de sessão.
- Teste: `backend/src/test/java/com/pdv2cloud/service/RecommendationPlanFilterTest.java` (3 testes). Cobre o método de filtragem. O controller continua sem teste próprio, porque depende de muitos beans.

### REC-10: teto mensal de IA atômico no débito

- `AiWalletService.DEBIT_SQL`: o mesmo UPDATE confere o saldo (`included_balance + balance >= :c`) e o teto do mês (`month_used + :c <= coalesce(monthly_cap, default_monthly_cap_credits) + included_granted`), a mesma conta do `wallet()`. Sem teto configurado em lugar nenhum, não há limite.
- Fluxo mantido: o `canSpend` continua barrando antes da chamada, com o mesmo motivo `NO_CREDITS`. No estouro concorrente, o `debit` devolve `false` e não grava no `ai_ledger`, igual ao saldo esgotado.
- **Troca a considerar:** antes, chamadas simultâneas faziam a loja passar um pouco do próprio teto. Agora, a chamada que perde a corrida já entregou a resposta e não é debitada: o custo fica com a plataforma, limitado ao mesmo pequeno número de chamadas simultâneas. Resolver os dois lados exigiria reservar o crédito antes da chamada à IA e devolver em caso de falha, o que muda todos os chamadores de `AiGate`.
- Teste: `backend/src/test/java/com/pdv2cloud/service/ai/platform/AiWalletDebitCapTest.java` (4 testes). Os testes conferem que saldo e teto estão no mesmo WHERE, que o estouro não debita nem registra uso, que o débito dentro do teto debita e registra, e que zero crédito não toca no banco. São testes com mock. A corrida real só se prova com banco.

### Testes

`mvn -B -q test` numa cópia do backend (inclui alterações de outros agentes já presentes na árvore): **459 testes, 0 falhas, 0 erros, 0 ignorados**. A linha de base informada era 437; os 7 testes novos deste lote estão incluídos, e o restante vem de outros agentes.

Arquivos deste lote: `V99__rls_remaining_market_tables.sql`, `PlanService.java`, `OpportunityController.java`, `RecommendationRepository.java`, `AiWalletService.java`, `RecommendationPlanFilterTest.java`, `AiWalletDebitCapTest.java`.
