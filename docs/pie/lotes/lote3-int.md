# Lote 3 — int: primeiros testes de integração com PostgreSQL real (RLS)

Até aqui o backend só tinha testes unitários com Mockito. Nenhum teste aplicava as migrations nem avaliava as políticas de RLS de verdade.

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| Dependências do Testcontainers | `testcontainers-postgresql` e `testcontainers-junit-jupiter` em escopo de teste. A versão vem do BOM do Spring Boot 4.1.1 (`testcontainers.version` 2.0.5), sem versão fixa no pom | `backend/pom.xml` | Build resolveu e o log mostra `Testcontainers version: 2.0.5` | Feito |
| Teste de RLS com Postgres real | `@Testcontainers(disabledWithoutDocker = true)` com `postgres:16-alpine` (mesma imagem da VPS). Aplica as migrations reais (`classpath:db/migration`) com o Flyway usando a role dona. Cria `pdv2cloud_app` NOSUPERUSER NOBYPASSRLS com os mesmos grants de `scripts/db/setup-tenant-roles.sh`. Conecta com essa role e define as variáveis com o mesmo SQL do `TenantAwareDataSource` (`app.current_market`, `app.is_admin`). JDBC puro, sem contexto Spring | `backend/src/test/java/com/pdv2cloud/integration/RowLevelSecurityIntegrationTest.java` | 7 testes: (1) a role não tem rolsuper nem rolbypassrls, e o RLS está ligado em invoices, alerts e billing_payments; (a) a loja A não lê linhas de B; (a) não grava nelas: UPDATE e DELETE afetam 0 linhas, e INSERT com market_id de B ou mover a própria linha para B dá SQLState 42501; a massa de B continua intacta; a loja grava no próprio mercado; (b) com `app.is_admin='true'` vê a mesma contagem que a role dona nas 3 tabelas; (c) a linha de billing_payments com market_id NULL aparece para as lojas A e B; sessão sem mercado não vê nada (fail-closed) | Feito; roda só no CI |
| Comportamento sem Docker | Classe pulada, não falha | — | `mvn -B -q test` numa cópia própria: `RowLevelSecurityIntegrationTest`: Tests run: 7, Failures: 0, Errors: 0, Skipped: 7 (Testcontainers: "Could not find a valid Docker environment") | Feito |

## Suíte completa (local, numa cópia em scratchpad/int)

`mvn -B -q test`: **Tests run: 475, Failures: 1, Errors: 0, Skipped: 7.** Os 7 pulados são os novos testes de RLS. A falha é em `ScheduledCronZoneTest.todoCronDeclaraOFusoDeBrasilia` (`crons` vazio, esperava 18 ou mais). É um teste novo e ainda não versionado de outro agente (zone dos crons). Ele falha do mesmo jeito com o pom original (`-Dtest=ScheduledCronZoneTest`, exit 1 nos dois casos), então não tem relação com esta mudança.

Segunda rodada, com a árvore atualizada pelos outros agentes: **Tests run: 515, Failures: 1, Errors: 0, Skipped: 7.** É a mesma falha isolada em `ScheduledCronZoneTest`, e os 7 testes de RLS continuam pulados.

## Observações

- O nome termina em `IntegrationTest`, não em `IT`. O projeto não usa o failsafe, e o surefire só pega `*Test`/`*Tests`/`*TestCase`. Com `IT` o CI (`mvn -B -q test`) nunca rodaria o teste.
- A primeira execução REAL só vai acontecer no CI (ubuntu-latest tem Docker). O Docker local não responde. Se o CI acusar algo, os pontos mais prováveis são estes: o `CREATE EXTENSION pg_stat_statements` da V80 (funciona sem preload, mas não foi testado aqui) e colunas NOT NULL novas em markets/invoices/alerts/billing_payments vindas de migrations futuras (hoje o insert mínimo do teste atende).
- A V41 cria a `mercadoflow_app` como NOLOGIN. O teste usa a `pdv2cloud_app` do script de setup, que é a que o compose provisiona.

## Pendências

- Confirmar no primeiro run do CI que os 7 testes passam (não foram executados de verdade).
- Próximos candidatos: tabelas filhas com política via `parent` (invoice_items, supplier_order_items) e a política de `users` (V43).
