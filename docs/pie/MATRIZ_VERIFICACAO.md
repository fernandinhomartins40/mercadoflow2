# Matriz de verificação — PIE

**Data:** 22/10/2026 (atualizada com a medição de 23/10/2026) · **Versão:** `94cb791` em produção, migrations até a V108 aplicadas · **Ambientes:** local (Windows 11, Java 17, Maven 3.9.9, Node 24, sem Docker funcional), CI (GitHub Actions, Linux com Docker) e produção (leitura; escritas só com aprovação do dono).

Estados: **VERIFICADO EM PRODUÇÃO** (medido ou conferido na VPS depois do deploy) · **CORRIGIDO** (publicado em produção, com teste automatizado ou verificação local; o comportamento não foi exercitado em produção) · **PENDENTE** (falta correção, decisão ou teste) · **BLOQUEADO** (depende de ambiente ou acesso que a auditoria não tem). A rastreabilidade por domínio (INV-001…INV-076) está em [INVENTARIO_APLICACAO.md](INVENTARIO_APLICACAO.md).

**Limite estrutural:** os únicos testes com banco real são os 7 de RLS (Testcontainers, rodam no CI). Não há `@SpringBootTest`/MockMvc nem backend local com PostgreSQL. Nenhuma jornada completa (tela → API → banco) foi executada pela auditoria, e não se usam contas reais de produção.

## 1. Verificações gerais

| Verificação | Resultado | Onde |
|---|---|---|
| Suíte do backend (`mvn -B test`) | **582 testes, 0 falhas, 7 ignorados** (os 7 são os de Testcontainers) | local |
| Testes de RLS com PostgreSQL real | passando | CI |
| `npm run typecheck` / `npm run build` | exit 0 / exit 0 (em todos os lotes) | local |
| Migrations | todas até a V108 aplicadas | produção |
| Commits publicados | `8c434a2`, `c8f1a14`, `1f7e54c`, `8cb60bc`, `f18a601`, `7efdba8`, `ebe5f34`, `ba35db3`, `c952666`, `2c1a81b`, `94cb791` | produção |
| Saúde (22/10, antes do lote 1) | `/api/v1/health` 200 em 91 ms; 7 contêineres no ar | produção |

## 2. Jornadas e funções

| Jornada / função | Estado | Método de prova | Evidência / ressalva |
|---|---|---|---|
| Login, sessão e bloqueio de conta (SEC-B, SEG-05) | CORRIGIDO | unitário (`JwtAuthenticationFilterTest`, `CredentialsChangedTest`) | Login real não executado pela auditoria |
| 2FA do lojista (limite de tentativas, SEG-02) | CORRIGIDO | `TwoFactorAttemptsTest` | — |
| 2FA do superadmin e do ADMIN (SEG-08) | CORRIGIDO | `SuperAdminTwoFactorLoginTest` | Opcional; **ativar no superadmin: PENDENTE (dono)** |
| Token de serviço dos coletores | CORRIGIDO | `CatalogServiceTokenFilterTest` (6) | Gerado pelo deploy; coletores com fallback para o login antigo |
| Isolamento entre mercados (filtro, SEG-01) | CORRIGIDO | `TenantAccessNonCanonicalIdTest`, `TenantAccessFilterTest` | — |
| Isolamento entre mercados (RLS no banco, SEC-E) | CORRIGIDO | 7 testes com PostgreSQL real no CI; catálogo de produção | V99 aplicada; role sem `BYPASSRLS`; tabelas filhas e `users` sem teste dedicado |
| Ingestão de notas pelo agente (HMAC, fila) | PENDENTE | leitura + log de produção | Recusa correta de timestamp defasado no log; SEG-13/AGT-04 (timestamp fora da assinatura) aberto |
| Agregação diária (`DailyAggregationJob`, PERF-03) | CORRIGIDO | `DailyAggregationJobTest` | Conferir `select count(*) from sales_analytics` em produção |
| Tendência de produto (PERF-01) | **VERIFICADO EM PRODUÇÃO** | média em `pg_stat_statements` | 287 s → 303 ms |
| Fila de busca de foto (PERF-02) | **VERIFICADO EM PRODUÇÃO** | média em `pg_stat_statements` | 1.831 → 790 ms |
| Reparo de imagens do catálogo (`CatalogImageRepairJob`, PERF-06) | **VERIFICADO EM PRODUÇÃO** (desligado) | CPU do Postgres | Ligado no lote 3; ocupava ~57 s de banco a cada 60 s; desligado em `c952666`: CPU de 91% para < 1% |
| Telas Início e Comprar (tempo de resposta) | PENDENTE | — | Levavam > 30 s em 23/10; novo teste depois de desligar o job (dono) |
| Requisições lentas (observabilidade) | CORRIGIDO | `SlowRequestLogFilterTest` | Log de toda requisição > 800 ms (`2c1a81b`) |
| Alertas de hora em hora (`AlertGenerationJob`) | **VERIFICADO EM PRODUÇÃO** (desligado) | configuração | `app.alerts.generation-enabled=false` desde jul/2026; Landing fala das oportunidades diárias |
| Troca de plano em atraso (REC-01, D-02) | CORRIGIDO | `RevenueProtectionTest`, `RevenueDecisionsTest` | — |
| IA, agentes e créditos para conta encerrada (REC-02, D-04) | CORRIGIDO | `AiGateAccountStateTest`, `CopilotAgentsJobTest`, `AiWalletRevenueTest` | — |
| MCP (loja encerrada, plano, lote JSON-RPC: REC-03, D-06, SEG-07) | CORRIGIDO | `McpKeyAccountStateTest`, `McpKeyPlanTest`, `McpControllerBatchTest` | — |
| Leitura paga do Confere (REC-04) | CORRIGIDO | `ConfereReadChargeTest` | — |
| Webhook Asaas (token, idempotência, fora de ordem, estorno D-01) | CORRIGIDO | unitário (REC-05, `RevenueDecisionsTest`) | Integração real com o Asaas: BLOQUEADO (proibido cobrar de verdade) |
| Pausa e retomada (REC-06) | CORRIGIDO | unitário | Aprovado pelo dono; acompanhar a 1ª retomada real |
| Desistência em 7 dias (CDC art. 49) | CORRIGIDO | `WithdrawalServiceTest` (9) | V108 aplicada; estorno real no Asaas não exercitado |
| Cobrança Stripe | CORRIGIDO (removida) | suíte; `grep -i stripe` | `7efdba8`; dados antigos mantidos só para leitura |
| Oportunidades pagas no plano Grátis (REC-07) | CORRIGIDO | `RecommendationPlanFilterTest` | — |
| Webhook de parceiro e proxy de imagem (SSRF e DNS rebinding, SEG-06) | CORRIGIDO | `PartnerWebhookSsrfTest`, `PartnerWebhookDeliveryGuardTest`, `PinnedHttpTest` | `LlmClient`/`JevClient` sem IP fixado: PENDENTE |
| Análise de campanha (IDOR, SEG-04) | CORRIGIDO | `CampaignProductIntelligenceTenantTest` | — |
| Cancelamento do pareamento do caixa (SEG-12) | CORRIGIDO | `AgentPairingCancelTest` (4) | Programa do caixa envia o segredo (`8cb60bc`) |
| Ligar o caixa pelo código (PRD-05) | CORRIGIDO | typecheck/build | Sem teste ponta a ponta com o instalador |
| Auto-atualização do agente Windows (AGT-01, AGT-03/05/06) | CORRIGIDO | script local; `check_config.py` (9 verificações) | — |
| Instalador do agente (ACL, AGT-02; envio pelo CI) | CORRIGIDO | `icacls` numa pasta de teste; `ebe5f34` | Instalador 1.0.104 publicado (**VERIFICADO EM PRODUÇÃO**); teste num Windows: PENDENTE (dono) |
| Agente Windows (suíte automatizada) | BLOQUEADO | `unittest discover` = 0 testes | Fluxo real exige Windows com PDV |
| Coletores de catálogo (credencial, COL-01) | CORRIGIDO | `docker compose config` | — |
| Estados de erro do frontend (API fora) | CORRIGIDO | Playwright local, 82 capturas antes/depois | [evidencias/ux/](evidencias/ux/) |
| Contagem de estoque web e Bipaê (PRD-09) | CORRIGIDO | typecheck/build | Sem leitor USB físico nem backend real |
| Menu de 9 itens, ganho único e teto (PRD-13) | CORRIGIDO | typecheck/build | Sem verificação visual com dados reais |
| CSS do encarte e do Bipaê (PRD-12) | CORRIGIDO | comparação pixel a pixel local | −67% (encarte) e −63% (Bipaê) em gzip |
| Landing (catálogo de planos, redesenho, responsividade) | CORRIGIDO | typecheck/build; medição da página | 320 px: 10.697 → 9.555 px de altura, sem rolagem horizontal |
| Exclusão de conta (LGPD-03) | CORRIGIDO | `AccountDeletionServiceTest`, `AccountAnonymizerTest`, `AccountDeletionJobTest` | V103 aplicada; teste ponta a ponta com PostgreSQL: PENDENTE |
| Baixar meus dados (S6) | CORRIGIDO | `PersonalDataExportServiceTest` (6) | Download no Android (WebView): PENDENTE de teste no aparelho |
| Aceite registrado dos documentos legais (S1) | CORRIGIDO | `LegalAcceptanceTest` (6) | V106 aplicada; todo usuário de mercado verá a tela de aceite no próximo acesso |
| Consentimento do WhatsApp (S7) | CORRIGIDO | `WhatsAppConsentTest` (5) | V107 aplicada |
| Retenção (CPF 5 anos, tokens 90 dias, IA 2 anos, auditoria 5 anos, IP 12 meses) | CORRIGIDO | `PersonalDataRetentionJobTest` (9) | 1ª execução em produção não medida pela auditoria |
| Anonimização do CPF de um consumidor a pedido (S5) | CORRIGIDO | `ConsumerAnonymizationServiceTest` (5) | — |
| IA só com modelos pagos (LGPD-07) | CORRIGIDO | `PaidModelsOnlyTest`, `PaidModelRoutingTest`, `VoiceServiceTest` | V104 e V105 aplicadas; conferir o "Testar" do OpenRouter com `data_collection: deny` |
| Políticas, termos e DPA públicos (LGPD-02/04) | CORRIGIDO | `grep -c PREENCHER` = 0; build | Revisão por advogado com OAB: PENDENTE |
| Crons no horário de Brasília (PERF-09) | CORRIGIDO | `ScheduledCronZoneTest` | — |
| Backup diário (BKP-01) | **VERIFICADO EM PRODUÇÃO** | execução + `pg_restore -l` | 459 MB, cron 03:00 de Brasília; cópia na mesma VPS; restauração completa: PENDENTE |
| Espaço morto e visibilidade do banco (PERF-04/05) | **VERIFICADO EM PRODUÇÃO** | tamanhos e `relallvisible` | 4.150 → 3.744 MB; 45% → 100% |
| Conta de teste e role ociosa (SEC-D) | **VERIFICADO EM PRODUÇÃO** | `SELECT` em produção | Conta desativada; `pdv2cloud_app NOLOGIN` |
| Jornadas do lojista ponta a ponta (cadastro → pareamento → decidir → pedido → conferência → contagem → encarte → assinatura → equipe) | BLOQUEADO | — | Sem backend com banco local; não usar contas reais |
| App Android Bipaê 1.0.1 (versionCode 2) | BLOQUEADO | — | Não executado em aparelho; envio para revisão depende da credencial da Play Console (dono) |
