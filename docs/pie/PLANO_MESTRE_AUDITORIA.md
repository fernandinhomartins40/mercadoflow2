# Plano mestre da auditoria — PIE

**Data:** 22/10/2026 (atualizado com a medição de 23/10/2026) · **Escopo:** backend Spring Boot, frontend React/Capacitor (Bipaê), agente Windows (Python), coletores, banco e VPS de produção. **Execução:** coordenador e agentes em paralelo (5 no lote 1, 14 no lote 3, 4 no lote 4). **Versão final em produção:** `94cb791` (`main`), com as migrations até a V108 aplicadas.

Ordem do protocolo §9: vulnerabilidades e vazamentos → receita e isolamento → perda de dados → jornadas → gargalos → produto. Evidência detalhada em cada relatório:
[segurança/LGPD/receita](RELATORIO_SEGURANCA_LGPD_RECEITA.md) · [performance/VPS](RELATORIO_PERFORMANCE_VPS.md) · [produto](OPORTUNIDADES_PRODUTO.md) · [matriz](MATRIZ_VERIFICACAO.md) · [validação final](RELATORIO_VALIDACAO_FINAL.md) · [inventário](INVENTARIO_APLICACAO.md) · [parecer jurídico](juridico/PARECER_LGPD.md) · lotes em [lotes/](lotes/).

Estados usados neste plano e na matriz: **VERIFICADO EM PRODUÇÃO** (medido ou conferido na VPS depois do deploy) · **CORRIGIDO** (publicado, com teste automatizado ou verificação local, sem prova do comportamento em produção) · **PENDENTE** (falta correção, decisão ou teste) · **BLOQUEADO** (depende de ambiente ou acesso que a auditoria não tem).

## 1. Achados consolidados (lote 1, com o estado final)

| ID | Categoria | Problema comprovado | Evidência | Prior. | Correção | Teste de aceite | Estado final |
|---|---|---|---|---|---|---|---|
| SEG-01 | Isolamento | `{marketId}` não canônico pulava a checagem de tenant, de conta restrita e de papel | `TenantAccessFilter` | **P0** | 400 para id não canônico | `TenantAccessNonCanonicalIdTest` | CORRIGIDO (`8c434a2`) |
| REC-01 | Receita | Troca de plano reativava conta inadimplente sem pagamento | `BillingController` → `paymentConfirmed` | **P0** | `SubscriptionService.changePlan` | `RevenueProtectionTest` | CORRIGIDO (`8c434a2`); D-02 completa no lote 3 |
| SEC-A | Segurança | CSRF: cookie `SameSite=None` em produção | `application.yml:52` | P1 | Padrão `Lax` | configuração | CORRIGIDO (`8c434a2`) |
| SEC-B | Sessão | Token de conta bloqueada seguia válido por até 30 dias | `JwtAuthenticationFilter` | P1 | Exige `isEnabled()` | `JwtAuthenticationFilterTest` | CORRIGIDO (`8c434a2`) |
| SEG-02 | Segurança | Limite de tentativas do 2FA nunca valia | `TwoFactorService.complete` | P1 | `noRollbackFor` | `TwoFactorAttemptsTest` | CORRIGIDO (`8c434a2`) |
| REC-02 | Receita/custo | IA, WhatsApp e agentes para conta cancelada, suspensa ou vencida | `AiGate`, jobs Copilot | P1 | `AccessPolicy.allowsPaidUse` | `AiGateAccountStateTest`, `CopilotAgentsJobTest` | CORRIGIDO (`8c434a2`); D-04 no lote 3 |
| REC-03 | Receita | Chave MCP de loja encerrada lia dados | `McpKeyService.resolve` | P1 | Exige `canLogin` | `McpKeyAccountStateTest` | CORRIGIDO (`8c434a2`); D-06 no lote 3 |
| REC-07 | Receita | Oportunidade paga visível no Grátis | `OpportunityController`, `IntelligenceCenterController` | P1 | Filtro por plano | `RecommendationPlanFilterTest` | CORRIGIDO (lote 1 + resto no lote 2) |
| AGT-01 | Segurança local | Escalada para SYSTEM pela auto-atualização | `updater.py` | P1 | `mkdtemp` | script local | CORRIGIDO (`8c434a2`) |
| COL-01 | Segredos | Senha do superadmin na linha de comando | `docker-compose.vps.yml` | P1 | Variáveis de ambiente; depois token de serviço (SEG-08) | `docker compose config` | CORRIGIDO |
| PERF-03 | Dados | Agregação diária falhava toda noite; `sales_analytics` vazia | log do cron | P1 | Transação por mercado e dia | `DailyAggregationJobTest` | CORRIGIDO; conferir `count(*)` de `sales_analytics` em produção |
| PERF-01 | Performance | Tendência de produto até 20 min | `pg_stat_statements` | P1 | `join unnest` | média em produção | **VERIFICADO EM PRODUÇÃO**: 287 s → 303 ms |
| REC-06 | Receita | Pausar e retomar dava meses grátis | `SubscriptionService.resume` | P1 | Recuo do período e reagendamento no Asaas | `RevenueProtectionTest` | CORRIGIDO, aprovado pelo dono; acompanhar a 1ª retomada real no Asaas |
| LGPD-01 | LGPD | CPF do consumidor da NFC-e em claro, sem retenção | `InvoiceProcessingService.java:197` | P1 | Máscara após 5 anos (lote 3) e anonimização a pedido (lote 4) | `PersonalDataRetentionJobTest`, `ConsumerAnonymizationServiceTest` | CORRIGIDO |
| LGPD-02/03/04 | LGPD | Política com `[PREENCHER]`; exclusão só por e-mail; sem política do painel | `privacidade.html`, `AccountScreen.tsx` | P1 | Políticas e termos (FUSE AGENCIA LTDA); exclusão no app com 30 dias | `AccountDeletionServiceTest`, `AccountAnonymizerTest` | CORRIGIDO; revisão por advogado com OAB PENDENTE |
| SEG-05 | Sessão | JWT sem revogação após reset de senha ou transferência | `PasswordResetService` | P1 | `credentials_changed_at` (V98) | `CredentialsChangedTest` | CORRIGIDO (`c8f1a14`) |
| SEG-08 | Segurança | Superadmin e ADMIN sem 2FA | `AuthService.superAdminLogin` | P1 | 2FA opcional + token de serviço dos coletores | `SuperAdminTwoFactorLoginTest`, `CatalogServiceTokenFilterTest` | CORRIGIDO (`1f7e54c`); **ativar o 2FA do superadmin: PENDENTE (dono)** |
| SEG-04 | Isolamento | IDOR na análise de campanha | `CampaignProductIntelligenceService:81` | P2 | Filtro por mercado | `CampaignProductIntelligenceTenantTest` | CORRIGIDO |
| SEG-06 | Segurança | SSRF no webhook de parceiro | `PartnerApiController` | P2 | Guarda no cadastro, na entrega e IP fixado (`PinnedHttp`) | `PartnerWebhookSsrfTest`, `PinnedHttpTest` | CORRIGIDO; `LlmClient` e `JevClient` sem IP fixado (PENDENTE) |
| REC-04 | Receita | Corrida na leitura paga do Confere | `ConfereService` | P2 | Reserva atômica | `ConfereReadChargeTest` | CORRIGIDO |
| REC-05 | Receita | OVERDUE fora de ordem atrasava conta paga | `AsaasWebhookService` | P2 | Ignora fatura já paga | `RevenueProtectionTest` | CORRIGIDO |
| PERF-02 | Performance | Fila de foto: 2,45 s a cada 5 min | `EXPLAIN` | P2 | Reescrita + índice parcial V97 | média em produção | **VERIFICADO EM PRODUÇÃO**: 1.831 → 790 ms |
| PRD-01/02/03 | Produto | Erros técnicos e falhas mostradas como "nada a fazer" | capturas Playwright | P2 | Mensagens claras e "Tentar de novo" | capturas antes/depois | CORRIGIDO (lotes 1 e 2) |
| BKP-01 | Dados | `pg_dump` só no deploy; RPO de até 7 dias | `deploy-web.sh:445` | P2 | `deploy/backup-daily.sh` às 03:00 de Brasília, 14 dias | `pg_restore -l` | **VERIFICADO EM PRODUÇÃO** (459 MB); cópia diária fora da VPS e restauração completa PENDENTES |
| PERF-04/05 | Performance | 406 MB mortos; visibilidade de 45% | `pg_stat_user_tables` | P3 | `VACUUM FULL` e `VACUUM ANALYZE` (aprovados) | tamanho depois | **VERIFICADO EM PRODUÇÃO**: 4.150 → 3.744 MB; 45% → 100% |
| PERF-06 | Operação | Job de reparo de imagens nunca rodava | `printenv` do cron | P3 | Ligado no lote 3; **desligado** em `c952666` depois da medição de 23/10 (§2.5) | CPU do Postgres | **VERIFICADO EM PRODUÇÃO** (desligado) |
| SEC-D / SEC-E | Segurança | Conta de teste antiga; role ociosa com login; 8 tabelas sem RLS | `SELECT` em produção | P3 | Conta desativada, `NOLOGIN`, RLS na V99 | catálogo + CI | **VERIFICADO EM PRODUÇÃO** (SEC-D); CORRIGIDO e provado no CI com PostgreSQL real (SEC-E) |
| SEC-C / SEG-03 | Segredos | Segredo JWT no histórico público | hashes | — | Segredo das sessões trocado (lote 3) | comparação de hashes | CORRIGIDO |
| Demais | — | SEG-09/10/11 e REC-10 (lote 2); SEG-12, AGT-02, REC-08 (D-01), REC-09, LGPD-05, LGPD-07 (lote 3); AGT-03/05/06, LGPD-06 (lote 2) | lotes | P2–P3 | ver §2 | — | CORRIGIDO |
| Abertos | — | SEG-13/AGT-04 (HMAC da ingestão sem timestamp assinado), REC-11 (recurso fora do catálogo sai liberado), IA-03/IA-04 (sem achado, só recomendações) | lotes | P2–P3 | — | — | PENDENTE / ACEITO |

## 2. Lotes executados e publicados

| Lote | Commit | Conteúdo | Testes (suíte local) |
|---|---|---|---|
| 1 | `8c434a2` | Descoberta, medição na VPS e correções P0/P1 (§1) | 437, 0 falhas |
| 2 | `c8f1a14` | §2.1 | 463, 0 falhas |
| 3 | `1f7e54c` + `8cb60bc` | §2.2 | 549 / 552, 0 falhas |
| Bipaê | `f18a601` | App 1.0.1 (versionCode 2) | — |
| 4 | `7efdba8` | §2.3 | 581, 0 falhas |
| Pós-lote 4 | `ebe5f34`, `ba35db3`, `c952666`, `2c1a81b`, `94cb791` | §2.4 e §2.5 | 582, 0 falhas, 7 ignorados |

### 2.1 Lote 2 (22/10/2026, depois do 1º deploy)

| ID | Correção | Prova | Estado |
|---|---|---|---|
| SEG-05 | Revogação de JWT por `users.credentials_changed_at` (V98) | `JwtAuthenticationFilterTest` (+4), `CredentialsChangedTest`, `PasswordResetRevokesSessionsTest` | CORRIGIDO |
| SEG-09 | Rate limit sem `clear()` global; limites no token de parceiro e convites | `RateLimitFilterTest` (+3) | CORRIGIDO |
| SEG-10 | Aprovação de conexão de parceiro atômica | `ConnectApproveAtomicTest` | CORRIGIDO |
| SEG-11 | Dimensões da imagem lidas do cabeçalho (6000 px) | `ImageBombTest` | CORRIGIDO |
| SEG-06 | URL do webhook revalidada na entrega | `PartnerWebhookDeliveryGuardTest` | CORRIGIDO (rebinding no lote 3) |
| SEC-E | RLS nas 8 tabelas restantes (V99) | ensaio em produção com rollback; testes de RLS no CI (lote 3) | CORRIGIDO |
| REC-07 (resto) | `/recommendations/history` e ações por id filtradas por plano | `RecommendationPlanFilterTest` | CORRIGIDO |
| REC-10 | Teto mensal de IA no próprio `UPDATE` do débito | `AiWalletDebitCapTest` | CORRIGIDO |
| AGT-03/05/06, LGPD-06 | Agente sem chave em claro, hash obrigatório, sem `http://`; IP de auditoria confiável | `check_config.py`, `AuditClientIpTest` | CORRIGIDO |
| PRD-02/03/06/07/08/10/11 | Estados de erro, botões por papel, linguagem simples, `h1`, alvos de toque | typecheck/build | CORRIGIDO |
| PERF-04/05, SEC-D | `VACUUM FULL`, `VACUUM ANALYZE`, conta de teste desativada, `pdv2cloud_app NOLOGIN` | medido em produção | VERIFICADO EM PRODUÇÃO |

### 2.2 Lote 3 (22/10/2026) — decisões do dono (`1f7e54c`, `8cb60bc`)

| ID | Correção | Prova | Detalhe | Estado |
|---|---|---|---|---|
| Testes de RLS | 7 testes com PostgreSQL real (Testcontainers, `postgres:16-alpine`), role sem bypass | passam no CI; pulados sem Docker local | [lote3-int](lotes/lote3-int.md) | CORRIGIDO (CI) |
| SEG-08 | 2FA opcional para superadmin/ADMIN; token de serviço dos coletores restrito às rotas de catálogo | `SuperAdminTwoFactorLoginTest` (4), `CatalogServiceTokenFilterTest` (6) | [lote3-mfa](lotes/lote3-mfa.md) | CORRIGIDO; ativar o 2FA: PENDENTE (dono) |
| SEG-12 | Cancelar pareamento aprovado exige o segredo do agente; o programa do caixa passou a enviá-lo (`8cb60bc`) | `AgentPairingCancelTest` (4) | [lote3-res](lotes/lote3-res.md) | CORRIGIDO |
| SEG-06 (rebinding) | `PinnedHttp`: IP fixado com TLS pelo nome original, no webhook de parceiro e no proxy de imagens | `PinnedHttpTest` (5) + experiência de TLS | lote3-res | CORRIGIDO; `LlmClient`/`JevClient` PENDENTES |
| AGT-02 | Instalador restringe `C:\ProgramData\PDV2Cloud` a SYSTEM e Administradores | `icacls` numa pasta de teste; Inno Setup não executado | lote3-res | CORRIGIDO; teste no Windows PENDENTE (dono) |
| REC-09 | Webhook Stripe atômico e fora de ordem ignorado | `StripeWebhookOrderingTest` | lote3-res | Superado: Stripe removida no lote 4 |
| SEG-03 | Segredo das sessões (JWT) trocado | — | validação §9 | CORRIGIDO |
| D-01 (REC-08) | Estorno/contestação retira créditos não usados e põe a assinatura em atraso | `RevenueDecisionsTest`, `AiWalletRevenueTest` | [lote3-rec3](lotes/lote3-rec3.md) | CORRIGIDO |
| D-02 | Sem downgrade com pagamento em aberto | `RevenueDecisionsTest` | lote3-rec3 | CORRIGIDO |
| D-04 | Sem créditos mensais para conta cancelada/suspensa; pagamento não religa loja desligada pelo superadmin (V101) | `AiWalletRevenueTest`, `MarketAdminDisableTest` | lote3-rec3 | CORRIGIDO |
| D-06 | Chave MCP exige o recurso de exportação de dados | `McpKeyPlanTest` (4) | lote3-rec3 | CORRIGIDO |
| LGPD-01/05 | `PersonalDataRetentionJob` (01:30): CPF mascarado após 5 anos (V102); tokens 90 dias, WhatsApp/IA 2 anos, auditoria 5 anos | `PersonalDataRetentionJobTest` | [lote3-ret](lotes/lote3-ret.md) | CORRIGIDO |
| LGPD-03 | Excluir minha conta no painel e no Bipaê; bloqueio na hora, anonimização em 30 dias, desistência (V103) | `AccountDeletionServiceTest` (8), `AccountAnonymizerTest` (5), `AccountDeletionJobTest` (2) | [lote3-del](lotes/lote3-del.md) | CORRIGIDO |
| LGPD-02/04 | Política do Bipaê sem `[PREENCHER]`; política e termos do painel e do agente com o controlador FUSE AGENCIA LTDA | `grep -c PREENCHER` = 0; build | [lote3-pol](lotes/lote3-pol.md) | CORRIGIDO; revisão OAB PENDENTE |
| LGPD-07 | IA só com modelos pagos (V104); OpenRouter com `data_collection: deny`; Deepgram com `mip_opt_out`; Groq, Cerebras, NVIDIA NIM e Gemini fora do catálogo do lojista (V105, `8cb60bc`) | `PaidModelsOnlyTest` (7), `PaidModelRoutingTest` (4), `VoiceServiceTest` | [lote3-ia](lotes/lote3-ia.md) | CORRIGIDO; conferir "Testar" do OpenRouter em produção |
| PERF-09 | 18 crons com `zone = "America/Sao_Paulo"` | `ScheduledCronZoneTest` | [lote3-tz](lotes/lote3-tz.md) | CORRIGIDO |
| PERF-10 | `shm_size: 256m` no contêiner do banco | `docker compose config` | `1f7e54c` | CORRIGIDO |
| BKP-01 | `deploy/backup-daily.sh`, 03:00 de Brasília, 14 dias | executado: 459 MB, `pg_restore -l` | `1f7e54c` | VERIFICADO EM PRODUÇÃO |
| PERF-06 | Reparo de fotos movido para o contêiner de jobs | — | `1f7e54c` | Revertido em `c952666` (§2.5) |
| PRD-05 | Ligar o caixa num fluxo só (código, 3 passos) | typecheck/build | [lote3-caixa](lotes/lote3-caixa.md) | CORRIGIDO |
| PRD-09 | Contagem com os mesmos textos e estados na web e no Bipaê; leitor USB | typecheck/build | [lote3-cont](lotes/lote3-cont.md) | CORRIGIDO |
| PRD-13 | Menu de 9 itens, cálculo único de ganho, teto de bom senso | typecheck/build | [lote3-menu](lotes/lote3-menu.md) | CORRIGIDO, sem verificação visual |
| PRD-12 | CSS do encarte −67% e do Bipaê −63% (gzip) | comparação pixel a pixel | [lote3-css](lotes/lote3-css.md) | CORRIGIDO |
| PRD-04 | Landing lê o catálogo de planos (`GET /v1/plans`) | typecheck/build | [lote3-land](lotes/lote3-land.md) | CORRIGIDO |
| Contato | Privacidade e comercial: fuseagencia10@gmail.com | — | `8cb60bc` | CORRIGIDO |

### 2.3 Lote 4 (22/10/2026) — parecer jurídico e cobrança (`7efdba8`)

| Item do parecer | Correção | Prova | Detalhe | Estado |
|---|---|---|---|---|
| S1 / R8 | Aceite registrado de Termos, Política e DPA (dono) com data, IP, user-agent e versão (V106); novo aceite quando a versão muda; `/contrato-operador` público | `LegalAcceptanceTest` (6) | [lote4-aceite](lotes/lote4-aceite.md) | CORRIGIDO |
| S6 | "Baixar meus dados" (`GET /me/data-export`) no painel e no Bipaê, 1 vez a cada 10 min | `PersonalDataExportServiceTest` (6) | [lote4-export](lotes/lote4-export.md) | CORRIGIDO; download no Android PENDENTE de teste |
| S4 / R6 | IP e navegador da auditoria apagados após 12 meses (evento fica 5 anos) | `PersonalDataRetentionJobTest` (9) | [lote4-priv](lotes/lote4-priv.md) | CORRIGIDO |
| S5 | Mascarar o CPF de um consumidor a pedido do mercado (dono/gerente) | `ConsumerAnonymizationServiceTest` (5) | lote4-priv | CORRIGIDO |
| S7 | Consentimento do WhatsApp com data, IP, número e versão; revogação guardada (V107) | `WhatsAppConsentTest` (5) | lote4-priv | CORRIGIDO |
| R11 | Stripe removida do código, da configuração e dos textos (dados antigos mantidos) | suíte; `grep -i stripe` | [lote4-bill4](lotes/lote4-bill4.md) | CORRIGIDO |
| S2 / R9 | Desistência em 7 dias da primeira contratação, com estorno integral pelo Asaas (V108) | `WithdrawalServiceTest` (9) | lote4-bill4 | CORRIGIDO; estorno real no Asaas não exercitado |

### 2.4 Publicações depois do lote 4

| Commit | O que mudou | Prova | Estado |
|---|---|---|---|
| `ebe5f34` | Envio do instalador à VPS com 3 tentativas, conexão vigiada e limite de 45 min (antes: um envio falhou com exit 255 e outro travou até o limite de 20 min) | instalador 1.0.104 publicado | VERIFICADO EM PRODUÇÃO |
| `ba35db3` | Landing redesenhada; fala das oportunidades diárias (os alertas de hora em hora estão desligados em produção desde jul/2026, `app.alerts.generation-enabled=false`) | build; 390 px sem rolagem horizontal | CORRIGIDO |
| `c952666` | Job de reparo de fotos desligado (§2.5) | CPU do Postgres | VERIFICADO EM PRODUÇÃO |
| `2c1a81b` | `SlowRequestLogFilter`: registra requisições da API acima de 800 ms (rota com ids trocados por `{id}`, sem query string nem dado pessoal) | `SlowRequestLogFilterTest` | CORRIGIDO |
| `94cb791` | Landing responsiva de 320 a 1440 px; altura em 320 px de 10.697 para 9.555 px | medição da página | CORRIGIDO |

### 2.5 Lentidão de 23/10/2026 (Início e Comprar com mais de 30 s)

| Etapa | Fato |
|---|---|
| Sintoma | As telas Início e Comprar levavam mais de 30 s. |
| Medição | Com o site parado, o `CatalogImageRepairJob` (ligado no lote 3 ao ir para o contêiner de jobs) ocupava ~57 s de banco a cada 60 s, varrendo os 2,8 GB de `product_enrichments` página por página. O Postgres estava em 91% de CPU. |
| Correção | `c952666`: `CATALOG_IMAGE_REPAIR_ENABLED=false` no compose e no deploy. O `barcode-enricher` já busca as ~670 fotos que faltam. Religar só depois de reescrever a consulta. |
| Depois | CPU do Postgres de 91% para menos de 1%. |
| Observabilidade | `2c1a81b` passa a registrar no log toda requisição acima de 800 ms. |
| Falta | Novo teste de Início e Comprar depois de desligar o job (PENDENTE, dono). |

Lição: o lote 3 corrigiu a configuração (PERF-06) sem medir o custo da consulta do job. Ligar um job que varre tabela grande exige `EXPLAIN` e medição de CPU antes.

## 3. Pendências com o dono

1. Credencial da Play Console (`play-service-account.json`) e envio do Bipaê 1.0.1 para revisão.
2. Testar o instalador do agente num Windows (instalação nova e atualização; ACL da AGT-02).
3. Cláusulas-padrão da ANPD com os provedores estrangeiros (parecer A3, risco R1, P0).
4. Revisão das políticas, dos termos e do DPA por advogado inscrito na OAB.
5. Ativar o 2FA do superadmin (o token dos coletores já está no ar).
6. Novo teste de Início e Comprar depois de desligar o job de reparo.

Decisões já tomadas pelo dono: Stripe abandonada (só Asaas); IA só com modelos pagos; REC-06 aprovado; retenção com prazos longos; CPF mascarado após 5 anos; exclusão de conta em 30 dias; controlador FUSE AGENCIA LTDA (CNPJ 42.761.086/0001-15, Guarapuava/PR); contato fuseagencia10@gmail.com.

Pendências técnicas menores (sem decisão urgente): SEG-13/AGT-04, REC-11, IP fixado no `LlmClient`/`JevClient`, cópia diária do backup fora da VPS e teste de restauração completa, conferir `sales_analytics` preenchida, créditos de IA na desistência (lote4-bill4, item 1), pedido estornado ainda somado nos relatórios de receita (lote3-rec3).
