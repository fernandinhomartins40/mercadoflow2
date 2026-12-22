# Lote PIE — Segurança: identidade, autorização e vulnerabilidades do backend (Motor C, §5.1 e §5.3)

Data: 2026-10-22 · Escopo: `backend/` (Spring Boot 4 / Java 17). Fora do escopo: planos/créditos/pagamentos, frontend, LGPD/agente Python.
Método: análise estática com arquivo:linha, testes unitários novos (Mockito/MockMvc-free) e execução da suíte completa numa cópia isolada.
Não houve acesso à VPS nem a sistema externo. O estado de RLS em produção vem da medição do coordenador (citada como tal).

**Resultado da suíte (cópia isolada, `mvn -B -q test`):** 437 testes, 0 falhas, 0 erros, 0 ignorados (linha de base anterior: 406; a diferença inclui os 9 testes deste lote e os testes novos do agente principal).

---

## (a) Achados

| ID | Problema comprovado | Evidência (arquivo:linha) | Impacto | Prob. | Prior. | Correção | Teste de aceite | Estado |
|---|---|---|---|---|---|---|---|---|
| SEG-01 | **Bypass do isolamento de tenant com `{marketId}` não canônico.** `UUID.fromString` (usado pelo Spring para converter `{marketId}`) aceita `+bcdef1-…`, `abcdef1-…` (sem zero à esquerda) e segmento com dígito a mais. As regex do filtro exigem 8-4-4-4-12 hex, então a URL não casa, o filtro **pula** a checagem de mercado, de conta RESTRITA e de papel de equipe, e o controller recebe o UUID do mercado alheio. Vale para ~18% dos mercados (UUID v4 com segmento 1, 2 ou 5 começando em `0`); para o **próprio** mercado (mesma condição), um papel de equipe limitado (Conferente/Leitura) escapava do `TeamPermissions`. Comprovado com Java 17 do ambiente: `UUID.fromString("+abcdef1-2345-4678-9abc-def012345678")` = `0abcdef1-…`. | `security/TenantAccessFilter.java:44-45` (regex), `:55-56` (parceiro); `service/team/TeamPermissions.java:26`. Controllers que dependem **só** do filtro (sem `assertCanAccessMarket`): `MarketCommerceController` (0 chamadas em 15 rotas; `wholeNetwork=true` grava como sistema, `:123`, `:133`) e `DataParticipationController:29-41` (lê `markets`, tabela sem RLS). | Leitura de CNPJ/cidade e alteração de consentimentos/participação de dados de outro mercado; elevação de papel de equipe. RLS mitiga só tabelas com `market_id` e fora de `runAsSystem`. | Média (exige conta válida + id do alvo) | **P0** | Filtro recusa com 400 qualquer `/api/v1(/super-admin|/partner)?/markets/{seg}` cujo segmento (decodificado e com `trim`, como o Spring faz) vira UUID mas não está no formato canônico — fecha tenant, conta restrita, papel de equipe e parceiro de uma vez. | `TenantAccessNonCanonicalIdTest` (2 testes): formas `+…`, sem zero, `%2B…` e rota de parceiro detectadas; PUT `…/+abcdef1-…/data-participation` → 400 e não chega ao controller. | CORRIGIDO |
| SEG-02 | **Limite de 5 tentativas do 2FA nunca valia.** `complete()` grava `attempts + 1` e lança `IllegalArgumentException` dentro de `@Transactional`; a exceção desfaz o update. O mesmo para "queimar" o desafio na 5ª tentativa. Resta só o rate limit de 20/min por IP (o bucket por e-mail não se aplica ao `/login/2fa`, o corpo não tem e-mail). | `service/team/TwoFactorService.java:115-140` (antes `@Transactional` puro); `security/RateLimitFilter.java:46-53` | Força bruta do código TOTP de quem já tem a senha (≈100 palpites por desafio de 5 min por IP; ilimitado com vários IPs). | Baixa-média | **P1** | `@Transactional(noRollbackFor = IllegalArgumentException.class)` em `complete()`. | `TwoFactorAttemptsTest` (3): anotação presente; código errado chama `attempts = attempts + 1`; 5ª tentativa grava `used_at`. | CORRIGIDO |
| SEG-03 | **Segredo JWT real no histórico do Git (repositório público).** Valor default de `jwt.secret` em `application.yml` e `JWT_SECRET` em `docker-compose.yml` até o commit `0a11b0b` (2026-07-13), introduzido em `a9f03ef`. Se produção usa (ou usou sem rotacionar) esse valor, qualquer pessoa forja token de qualquer usuário, inclusive SUPER_ADMIN. Também `POSTGRES_PASSWORD=pdv2cloud` no histórico e default `${DATABASE_PASSWORD:pdv2cloud}` em `application-production.yml:5`. Valor **não reproduzido** aqui. | `git log -S` → commits `a9f03ef`, `0a11b0b`; `application-production.yml:5` | Tomada total de contas. | Desconhecida (depende de produção) | **P0** | Conferir na VPS que o `JWT_SECRET` atual difere do antigo (comparar hash, sem imprimir); rotacionar de qualquer forma (derruba sessões); remover o default de senha do banco em `application-production.yml`; considerar limpeza do histórico. | Hash SHA-256 do segredo em produção ≠ hash do valor do histórico. | PENDENTE (exige VPS/decisão) |
| SEG-04 | IDOR na análise de campanha: `analyze(marketId, campaignId)` buscava a campanha só por id. | `service/campaign/CampaignProductIntelligenceService.java:81` (chamado por `IntelligenceCenterController:260-270`) | Ver nome/datas/produtos de campanha de outro mercado (mitigado por RLS em `campaigns` com a role `mercadoflow_app`). | Baixa | P2 | Campanha de outro mercado é tratada como inexistente. | `CampaignProductIntelligenceTenantTest`: campanha de outro mercado → `null`, produtos não consultados. | CORRIGIDO |
| SEG-05 | **JWT sem revogação.** Reset de senha (`PasswordResetService.reset`), transferência de titularidade e troca de papel não invalidam tokens já emitidos (até 30 dias). Não existe "trocar senha" logado nem "sair de todos os dispositivos". O filtro já recusa usuário desativado/excluído (corrigido pelo principal). | `security/JwtTokenProvider.java` (só `sub/iat/exp`); `service/PasswordResetService.java:120-158`; `service/team/TeamService.java:283-305` | Quem roubou o token/cookie continua dentro depois da troca de senha. | Média | P1 | Recomendado: coluna aditiva `users.credentials_changed_at` (ou `token_version`), atualizada em reset/troca de papel/transferência; `JwtAuthenticationFilter` recusa token com `iat` anterior. Não implementado: precisa de migration e toca o filtro que o principal está editando. | Token emitido antes do reset → 401. | PENDENTE |
| SEG-06 | **SSRF no webhook de parceiro.** `PUT /api/v1/partner/webhook` aceitava qualquer `https://` (incl. `127.0.0.1`, `10.x`, `169.254.169.254`); a entrega faz POST do servidor e grava o erro (`last_error`). | `controller/PartnerApiController.java:141-160`; `service/partner/PartnerWebhookService.java:202` | Varredura/POST cego na rede interna da VPS. | Baixa (parceiros são homologados) | P2 | Cadastro passa por `OutboundUrlGuard.assertPublicHttps` (exceto hosts internos de `app.partner.internal-hosts` para o parceiro da casa). | `PartnerWebhookSsrfTest`: 4 URLs internas → 400, sem gravar. | CORRIGIDO (cadastro). Residual: URLs já gravadas e DNS rebinding — revalidar em `deliverDue` (PENDENTE). |
| SEG-07 | Lote JSON-RPC no MCP sem teto: um POST com N itens contava 1 no limite de 60/min. | `controller/McpController.java:52-63` | Custo/DoS por chave MCP. | Baixa | P3 | Teto de 20 itens por lote; cada item gasta o limite. | `McpControllerBatchTest` (2): 21 itens → 400; 3 lotes de 20 esgotam 60 chamadas e o 4º não executa. | CORRIGIDO |
| SEG-08 | Super admin e ADMIN (escopo global, bypass de RLS) **sem 2FA**; `superAdminLogin` ignora `totp_enabled`; `/api/v1/me/2fa` é só para MARKET_OWNER/MANAGER. Token de até 30 dias. | `service/AuthService.java:244-258`; `controller/MyAccountController.java:27` | Senha vazada = acesso a todos os mercados. | Baixa-média | P1 | Exigir TOTP para SUPER_ADMIN/ADMIN reutilizando `TwoFactorService.challenge/complete`; TTL curto para super admin. | Login super admin sem código → desafio, não token. | PENDENTE (precisa de UX) |
| SEG-09 | Rate limit: `MAX_KEYS` faz `clear()` de **todos** os buckets ao passar 50 000 chaves (zera a trava por conta); sem limite em `/api/v1/partner/oauth/token`, `/api/v1/public/invites/*/accept`; IP vem de `X-Real-IP` (forjável se a porta do backend ficar exposta sem o proxy). | `security/RateLimitFilter.java:118-123`, `:182-188` | Força bruta distribuída mais barata. | Baixa | P2 | Trocar o mapa por cache com expiração (ex.: Caffeine/LRU) em vez de `clear()`; bucket por IP nas duas rotas; garantir que só o proxy alcança a porta do backend. | Teste: 50 001 chaves não zeram o bucket de um e-mail travado. | PENDENTE |
| SEG-10 | `connectApprove` não é atômico: confere `PENDENTE` e só depois faz `update … where id = :id` sem condição de status; duas aprovações concorrentes do mesmo código podem ligar duas lojas. Aprovação também não confere o CNPJ do pedido com o da loja (só é exibido no preview). | `service/partner/FirstPartyService.java:623-650` | Vínculo indevido de parceiro (o código é a credencial, alta entropia). | Muito baixa | P3 | `update … where id = :id and status = 'PENDENTE'` antes do `link()` e falhar se 0 linhas; decidir regra de CNPJ (comercial). | Duas aprovações paralelas → só uma vale. | PENDENTE |
| SEG-11 | Decodificação de imagem antes do limite de lado: `ImageIO.read` decodifica tudo e só depois confere 6000 px (bomba de descompressão em PNG pequeno). | `service/art/ArtFileStorage.java:67-84`; `CatalogImageStorageService.java:128` | OOM/DoS por usuário autenticado. | Baixa | P3 | Ler dimensões com `ImageReader.getWidth/Height` antes de decodificar. | PNG 20 000×20 000 de poucos KB → 400 sem alocar. | PENDENTE |
| SEG-12 | `/api/v1/agent-pairing/cancel` cancela sessão só com `userCode` (sem `agentSecret`), inclusive APPROVED antes do claim. | `controller/AgentPairingController.java:151-155`; `service/AgentPairingService.java:229-242` | DoS do pareamento; código de 8 chars (31^8) + 30 req/min/IP torna inviável. | Muito baixa | P3 | Exigir `agentSecret` (o cliente `pdv2cloud-config/src/main/pairing-manager.ts:108` hoje só envia `userCode`; mudar os dois juntos). | — | ACEITO (documentado) |
| SEG-13 | HMAC da ingestão não assina o timestamp e usa a própria API key (enviada no header) como segredo: não protege contra quem vê a requisição; replay possível. | `security/HmacSignatureFilter.java:47-98` | Baixo (idempotência por chave de NF-e). | Baixa | P3 | Assinar `timestamp + corpo` e guardar nonce; ou aceitar TLS como controle. | — | ACEITO |
| SEG-14 | Contas de teste ADMIN e SUPER_ADMIN recriadas a cada deploy em produção quando `TEST_*_PASSWORD` existe (escopo global). | `config/TestUsersSeeder.java:59-90` | Credencial extra com acesso total. | Baixa | P2 | Desligar em produção ou rebaixar o "admin teste" para o mercado de teste sem bypass; nunca SUPER_ADMIN de teste em produção. | — | PENDENTE (decisão operacional) |

Pistas do agente de inventário — **veredito**:
- `SupplierOrderController`, `OfferDesignerController`, `SupplierController`: sem `@PreAuthorize` de classe, mas estão sob `/api/v1/markets/**` (exige papel de mercado em `SecurityConfig.java:110`) e **chamam** `assertCanAccessMarket` em todas as rotas (12/11, 32/33 — a 33ª é a própria anotação, 6/5). Seguros.
- `MarketCommerceController` e `DataParticipationController`: **confirmado** que dependem só do `TenantAccessFilter` (sem `MarketAccessService`). Eram exatamente as rotas exploráveis por SEG-01; com a correção, o filtro volta a cobri-las. Recomenda-se ainda adicionar `assertCanAccessMarket` (defesa em profundidade) — não feito para não mexer em regras de papel (`ownerOnly`, `TeamRole.DONO`).

Verificado e sem achado (amostra de IDOR dentro de `/markets/{id}`): Decisões do copiloto, chaves MCP, credenciais de IA, encartes, notas/pedidos do Confere, alertas, lista de compras, PDV, oportunidades/recomendações, pedidos de fornecedor, entregas e pedidos do commerce, equipe/convites, Offer Designer (templates/variantes/kits/jobs) — todos filtram por `market_id` no SQL/repositório. Portais `/seller/**` e `/industry/**` derivam o vendedor do principal e filtram por `seller_id`.

SQL injection: nenhum caso. Toda concatenação em SQL usa constantes ou `switch` fechado (`AdvancedAnalyticsService.java:393-407`, `DecisionService.java:72-80`, `ArtSearch.java:52-67` com parâmetros nomeados, `PartnerIngestService.java:159-262` com nomes de coluna fixos). `sortBy` do `InvoiceRepository` é parâmetro ligado.

Exposição de erros: `GlobalExceptionHandler.java:158-165` esconde detalhe de erro interno; `IllegalArgumentException` devolve a mensagem (textos de negócio) — aceitável. Login não enumera conta (resposta igual; motivo de bloqueio só para quem acertou a senha, `AuthService.java:167-177`).

Segredos versionados (árvore atual): nenhum valor real em `git grep` por padrões de chave (Stripe, AWS, Google, GitHub, Slack, Anthropic/OpenAI, Asaas, chave privada). `.env` não versionado; `.env.example` só com placeholders. `DevSeeder` tem senhas fixas, mas só no perfil `dev`. Histórico: ver SEG-03.

---

## (b) Rotas públicas avaliadas

| Rota | Controle | Veredito |
|---|---|---|
| `/api/v1/auth/login`, `/login/2fa`, `/super-admin/auth/login` | BCrypt; rate limit 20/min/IP + 10/15 min por e-mail (`RateLimitFilter.java:46-60`); desafio 2FA de 5 min, uso único | OK após SEG-02; super admin sem 2FA (SEG-08) |
| `/api/v1/auth/forgot-password`, `/reset-password` | Token 256 bits, só hash no banco, 30 min, uso único com `update … where used_at is null`, invalida os outros links; resposta não revela conta; 3 pedidos/15 min por usuário + 10/15 min por IP (`PasswordResetService.java:46-158`) | OK; não revoga sessões (SEG-05) |
| `/api/v1/auth/register` | 5/h por IP | OK |
| `/api/v1/public/invites/**` | Token 256 bits (hash), expira em 7 dias, revogável, uso único; e-mail duplicado recusado (`TeamService.java:139-200`, `:346-361`) | OK; sem rate limit (SEG-09, baixo) |
| `/api/v1/public/encartes/{slug}` | Slug aleatório 31^10 + `status = 'PUBLISHED'`; devolve só dados de vitrine (`ArtStudioService.java:384-400`) | OK (público por design) |
| `/api/v1/public/confere/terms`, `manifest`, `icon/*` | Conteúdo estático/configuração | OK |
| `/api/v1/public/partners`, `/connect/{code}` | Lista só parceiros homologados; código `mfx_` de alta entropia; dados do pedido só enquanto PENDENTE (`FirstPartyService.java:576-588`) | OK |
| `/api/v1/agent-pairing/start|claim|cancel|session/*` | Código 8 chars + segredo do agente (tempo constante no claim), TTL 15 min, 30 req/min/IP | OK; cancel sem segredo (SEG-12, aceito) |
| `/api/v1/mcp` | Chave `mfmcp_` (hash), conta precisa poder logar, 60/min por chave, só leitura no mercado da chave | OK após SEG-07 |
| `/api/v1/public/whatsapp/webhook` | `verify_token` e HMAC-SHA256 do corpo em tempo constante; segredo vazio = recusa (`WhatsAppChannel.java:254-274`) | OK |
| `/api/v1/stripe/webhook` | `Webhook.constructEvent` com segredo; sem segredo = recusa (`StripeWebhookController.java:75-87`) | OK |
| `/api/v1/public/asaas/webhook` | Revisado pelo principal | OK (fora deste lote) |
| `/api/v1/art-files/**` (GET) | Resource handler do Spring (bloqueia traversal); nomes UUID; só PNG/JPG/WebP por assinatura de bytes, 25 MB, ≤6000 px (`ArtFileStorage.java`) | OK; bomba de imagem (SEG-11) |
| `/api/v1/catalog/images/**` | `resolveStoragePath` normaliza e exige `startsWith(root)` (`CatalogImageStorageService.java:290-300`); fallback redireciona só para URL http(s) do enriquecimento | OK |
| `/api/v1/downloads/**` | Nomes de arquivo fixos; `arch` só escolhe x86/x64 | OK |
| `/api/v1/partner/oauth/token`, `/openapi.yaml` | Segredo do parceiro (hash) | OK; sem rate limit (SEG-09) |
| `/swagger-ui/**`, `/v3/api-docs/**` | `permitAll` no código, mas desligado no perfil `production` (`application-production.yml:34-40`) | OK em produção; não verificado na VPS |
| `/api/v1/generated/offers/**` | Não é público: exige só autenticação (qualquer mercado). Caminho contém o UUID do job | ACEITO (P3): conteúdo promocional, id não adivinhável |

---

## (c) Tabelas com `market_id` sem RLS

Medido em produção pelo coordenador (role `mercadoflow_app` sem SUPERUSER/BYPASSRLS, tabelas de outra role) e confirmado pela varredura estática das migrations (script em scratchpad: tabelas criadas depois da V42 sem `ENABLE ROW LEVEL SECURITY`; até a V42 a varredura de catálogo da V42 cobre tudo):

| Tabela | Migration | Quem lê/escreve | Filtra por mercado no código? |
|---|---|---|---|
| `ai_pilot_markets` | V61 | `AiPlatformConfig.java:394-429` (superadmin) | Sim (`where market_id = :m`) / tela só de superadmin |
| `billing_exceptions` | V76 | `BillingInsightsService.java:57,135,154` (SuperAdminBillingController) | Sim por mercado onde aplicável; rota só superadmin |
| `billing_payments` | V76 | `BillingInsightsService.java:99,146` (superadmin) | Sim (`where market_id = :m` em `account(root)`) |
| `commerce_campaign_targets` | V94 | `CommerceCampaignService.java:78,157,166,292` | Sim, via campanha do vendedor (`campaign(sellerId, id)` antes) e `requireAuthorized(seller, market)` |
| `commerce_price_list_markets` | V94 | `CommerceCatalogService.java:178,235,244,271` | Sim (lista do vendedor; `:271` usa `lm.market_id = :m`) |
| `ownership_transfers` | V75 | `TeamService.java:84,254-301` | Sim (`market_id = :r` ou `to_user_id = :u`) |
| `partner_connect_requests` | V95 | `FirstPartyService.java:511-685` | Busca por hash do código (credencial); status por `partner_id` (`:528`) |
| `partner_idempotency` | V85 | `PartnerApiController.java:212-233` | Sim (`partner_id`, `idem_key`, `market_id`, `path`) |

Conclusão: nenhuma leitura destas 8 tabelas depende do RLS; todas filtram no código. Ainda assim, recomenda-se habilitar RLS nelas numa migration aditiva (política padrão; `ownership_transfers` e `commerce_*` com cuidado, pois são lidas em `runAsSystem`). Observações: (1) `markets` não tem RLS por desenho — por isso SEG-01 era sério em `DataParticipationController`; (2) a V44 deixa visível a todos as linhas com `market_id IS NULL`; (3) 132 usos de `TenantContext.runAsSystem` desligam o RLS — nesses pontos o filtro Java é a única barreira.

---

## (d) Testes negativos executados

Suíte completa na cópia `scratchpad/seg/backend`: **437 testes, 0 falhas, 0 erros, 0 ignorados** (`exit=0`). Testes novos deste lote:

| Teste | Cenário negativo | Resultado |
|---|---|---|
| `security/TenantAccessNonCanonicalIdTest` (2) | `{marketId}` como `+abcdef1-…`, `abcdef1-…`, `%2Babcdef1-…`, rota de parceiro; usuário do mercado A faz PUT no mercado alheio | 2/2 passaram (400, não chega ao controller; formas canônicas e não-UUID seguem normais) |
| `service/team/TwoFactorAttemptsTest` (3) | Código errado; 5ª tentativa | 3/3 passaram |
| `service/campaign/CampaignProductIntelligenceTenantTest` (1) | Campanha de outro mercado | 1/1 passou |
| `controller/McpControllerBatchTest` (2) | Lote de 21; 4º lote após esgotar 60/min | 2/2 passaram |
| `controller/PartnerWebhookSsrfTest` (1) | Webhook para `127.0.0.1`, `10.0.0.5:8443`, `169.254.169.254`, `[::1]` | 1/1 passou (400, nada gravado) |

Prova manual (Java 17 do ambiente, `scratchpad/uuid/U.java`): `UUID.fromString` aceita `+abcdef1-…`, `abcdef1-…` e `1abcdef12-345-…` (trunca), base de SEG-01.

Não executado: testes contra a aplicação rodando ou produção (sem ambiente autorizado neste lote).

---

## (e) Riscos residuais

1. **SEG-03 (P0):** até provar que o `JWT_SECRET` de produção não é o do histórico, considere possível a falsificação de tokens. Ação na VPS (coordenador).
2. JWT sem revogação (SEG-05) e super admin/ADMIN sem 2FA (SEG-08): roubo de sessão ou senha vale até 30 dias, com escopo global no caso do super admin.
3. Defesa em profundidade: `MarketCommerceController` e `DataParticipationController` dependem só do filtro; qualquer regressão no `TenantAccessFilter` volta a expô-los. Recomenda-se `assertCanAccessMarket` neles e um teste de arquitetura que exija a chamada em todo controller de `/markets/{id}`.
4. `runAsSystem` (132 usos) desliga o RLS; a segurança desses trechos depende inteiramente dos filtros Java.
5. SSRF residual no webhook (URLs já gravadas, DNS rebinding na entrega) e rate limit com `clear()` global (SEG-09).
6. As 8 tabelas sem RLS estão filtradas no código hoje, mas sem a rede de segurança do banco.
7. Não verificado: configuração real do proxy (se `X-Real-IP` é sempre reescrito), Swagger desligado em produção, e que o backend roda de fato como `mercadoflow_app` (afirmado pelo coordenador).

### Arquivos alterados neste lote
- `backend/src/main/java/com/pdv2cloud/security/TenantAccessFilter.java` (SEG-01)
- `backend/src/main/java/com/pdv2cloud/service/team/TwoFactorService.java` (SEG-02)
- `backend/src/main/java/com/pdv2cloud/service/campaign/CampaignProductIntelligenceService.java` (SEG-04)
- `backend/src/main/java/com/pdv2cloud/controller/PartnerApiController.java` (SEG-06)
- `backend/src/main/java/com/pdv2cloud/controller/McpController.java` (SEG-07)
- Testes novos: `security/TenantAccessNonCanonicalIdTest.java`, `service/team/TwoFactorAttemptsTest.java`, `service/campaign/CampaignProductIntelligenceTenantTest.java`, `controller/McpControllerBatchTest.java`, `controller/PartnerWebhookSsrfTest.java`

## Lote 2 (22/10/2026)

Suíte do backend (`mvn -B -q test`, cópia limpa do backend): 461 testes, 0 falhas, 0 erros, 0 ignorados (17 testes novos deste lote; o restante do aumento sobre 437 veio de outras mudanças já presentes na árvore).

| ID | Correção | Arquivos | Teste | Estado |
|---|---|---|---|---|
| SEG-05 | Coluna aditiva `users.credentials_changed_at` (nula = nenhum token cai). Gravada no reset de senha, na desativação de membro (não na reativação), na troca de papel/loja de membro e, na transferência aceita, no antigo dono (o novo dono segue logado). O valor vem no `AppUserDetails` que o `CustomUserDetailsService` já carrega a cada requisição (sem consulta extra); `JwtAuthenticationFilter` recusa o token cujo `iat` + 1 s seja anterior a ele. Comportamento anterior (desativado/excluído → sem sessão) mantido. | `db/migration/V98__credentials_changed_at.sql`; `model/entity/User.java`; `security/AppUserDetails.java`, `CustomUserDetailsService.java`, `JwtTokenProvider.java` (`getIssuedAt`), `JwtAuthenticationFilter.java`; `service/PasswordResetService.java`; `service/team/TeamService.java` | `JwtAuthenticationFilterTest` (+4: token anterior cai, posterior vale, mesmo segundo vale, coluna nula não derruba); `CredentialsChangedTest` (3); `PasswordResetRevokesSessionsTest` (1) | CORRIGIDO (falta aplicar a V98 no deploy) |
| SEG-09 | Mapas de buckets viram `LinkedHashMap` em ordem de acesso (sincronizado). Ao passar de 50 000 chaves, desce a 45 000 tirando primeiro os mais antigos que ainda têm fichas; os travados só saem se não houver outro jeito. Novo limite por IP em `POST /api/v1/partner/oauth/token` (20/min) e em `/api/v1/public/invites/**` (30/15 min). O mapa por API key do agente, que não tinha teto, passou a usar a mesma limpeza. `X-Real-IP` segue como antes (depende do proxy). | `security/RateLimitFilter.java` | `RateLimitFilterTest` (+3: 50 001 chaves não zeram a trava de um e-mail; token do parceiro; convite) | CORRIGIDO |
| SEG-10 | `connectApprove` marca o pedido com `... where id = :id and status = 'PENDENTE'` **antes** de `link()` e confere as linhas afetadas; 0 linhas → "Este link já foi usado." sem vincular nem avisar o parceiro. Regra de CNPJ não mexida (comercial). | `service/partner/FirstPartyService.java` | `ConnectApproveAtomicTest` (aprovação concorrente perdida → erro, sem insert em `partner_market_links` nem webhook) | CORRIGIDO (parte de CNPJ segue PENDENTE, decisão comercial) |
| SEG-11 | `ImageDimensions` lê largura/altura do cabeçalho (`ImageReader.getWidth/getHeight` sobre `ImageInputStream`) e recusa acima de 6000 px antes do `ImageIO.read`. Aplicado no estúdio de encartes, no upload do catálogo e na recuperação de foto do catálogo (esta descarta a imagem). O catálogo não tinha teto de lado; passou a usar o mesmo 6000 px do estúdio. | `service/art/ImageDimensions.java` (novo); `service/art/ArtFileStorage.java`; `service/CatalogImageStorageService.java` | `ImageBombTest` (PNG 1×1 com IHDR de 20 000×20 000 → recusado no estúdio e no catálogo, nada gravado) | CORRIGIDO |
| SEG-06 (residual) | `deliverDue` revalida a URL com `OutboundUrlGuard.assertPublicHttps` antes de cada envio (exceto http para host de `app.partner.internal-hosts` do parceiro da casa, mesma regra do cadastro). Recusada → não envia, grava `last_error = "URL recusada: ..."` e segue o ciclo normal de tentativas até `FALHOU`. Resta a janela de DNS rebinding entre a checagem e a conexão do `HttpClient` (resolve de novo). | `service/partner/PartnerWebhookService.java` | `PartnerWebhookDeliveryGuardTest` (URL 127.0.0.1 gravada → erro registrado, nada entregue; regra do host interno) | CORRIGIDO (rebinding residual) |
