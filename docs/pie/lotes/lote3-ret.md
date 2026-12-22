# Lote 3 — ret: retenção LGPD (LGPD-01 e LGPD-05)

Job novo `PersonalDataRetentionJob` (perfil jobs, `@ConditionalOnProperty jobs.enabled`), todo dia às **01:30 de Brasília** (`zone = "America/Sao_Paulo"`). Nenhum outro job roda nesse horário: os demais ficam entre 02:00 e 06:00.

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| LGPD-01: CPF do consumidor em claro para sempre | Toda noite, o CPF/CNPJ do destinatário das notas com `data_emissao` de mais de 5 anos vira máscara: CPF → `***.***.***-NN`, CNPJ → `**.***.***/****-NN`, outro formato → `***`. Lotes de 5.000 (`UPDATE ... from (select ... order by data_emissao limit ?)`), cada um em autocommit, com teto de 200 lotes por noite. É idempotente: o filtro `not like '*%'` não pega o que já foi mascarado. O perfil de cliente (HMAC) não muda, porque só lê os últimos 365 dias e só documentos de 11 dígitos. | `backend/src/main/java/com/pdv2cloud/job/PersonalDataRetentionJob.java`; `backend/src/main/resources/db/migration/V102__consumer_document_masking_index.sql` (índice parcial em `invoices(data_emissao)` só com as notas ainda em claro) | `PersonalDataRetentionJobTest` (SQL, data de corte, limite, idempotência) | Corrigido |
| LGPD-05: sem retenção | Apaga em lotes de 5.000 (`delete ... where id in (select id ... where <data> < ? limit ?)`), com teto de 200 lotes por tabela e por noite. **90 dias após `expires_at`:** `password_reset_tokens`, `team_invites`, `mfa_challenges`. **2 anos após `created_at`:** `ai_whatsapp_messages`, `ai_usage_log`, `ai_context_traces`, `ai_agent_runs`, `ai_shadow_decisions`. **5 anos após `created_at`:** `audit_logs`. Cada tabela e coluna foi conferida nas migrations V5, V50, V61, V64, V65, V70 e V75. Nenhuma FK aponta para essas tabelas. Se uma tabela falhar, as outras seguem. | mesmo job | `PersonalDataRetentionJobTest` (prazos, SQL, teto, falha isolada, lista sem tabela financeira ou fiscal) | Corrigido |

## Fora da limpeza, de propósito
- Financeiro e fiscal: `ai_wallets`, `ai_ledger`, `ai_orders`, `ai_plans`, `invoices`/`invoice_items` (só mascarados), `nfe_documents`, `confere_*`, faturas.
- `nfe_documents.xml`: é NF-e de **compra**. O destinatário é o próprio mercado (CNPJ), não o consumidor. É documento fiscal e não foi tocado.
- `invoice_rejections` guarda só a chave, sem CPF. Nenhuma outra coluna de CPF de consumidor foi encontrada nas migrations.
- `ai_decisions`, `ai_lessons`, `ai_interpretations` e `ai_daily_briefs`: são conteúdo de negócio da loja (decisões aprovadas, rascunhos de pedido, memória), não registro de conversa. Ficaram de fora. Se o encarregado quiser incluir, basta somar uma linha na lista `PURGES`.
- `ai_admin_audit` é trilha administrativa. Se entrar, deve seguir o prazo de auditoria (5 anos). Não foi incluída.
- As conversas de chat não são gravadas em tabela, só no `ai_usage_log` (hash do contexto).

## Testes
- `mvn -B -q test -Dtest=PersonalDataRetentionJobTest` numa cópia (`scratchpad/ret/backend`): **7 testes, 0 falhas, 0 erros**.
- Suíte completa (`mvn -B -q test`, mesma cópia): exit=1, com **482 testes, 1 falha, 0 erros, 7 ignorados**. A única falha é `ScheduledCronZoneTest.todoCronDeclaraOFusoDeBrasilia`, arquivo novo de outro agente (PERF-09), que ainda não está versionado. A varredura do classpath dele achou 0 crons ("Expecting size of [] to be >= 18"), ou seja, o teste não chegou a avaliar nenhum job. Não o alterei. O cron do job novo já declara `zone = "America/Sao_Paulo"`.

## Pendências
- O índice da V102 é criado sem `CONCURRENTLY`, como na V39 e na V97: durante o deploy, as gravações de nota esperam a montagem do índice.
- A primeira execução em produção pode levar mais de uma noite se o acervo antigo for grande (teto de 1 milhão de linhas por tabela por noite). O log mostra a contagem de cada tabela.
- `ai_usage_log`, `ai_whatsapp_messages` e as demais tabelas de 2 anos não têm índice só por `created_at`. Quando nada vence, é uma varredura por tabela por noite. Se pesar, crie um índice depois.
- Ferramenta de anonimização por CPF a pedido do titular (LGPD-01, item 3): fora deste escopo.
