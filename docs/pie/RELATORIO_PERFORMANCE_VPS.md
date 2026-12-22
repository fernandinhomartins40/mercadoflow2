# Relatório de performance e VPS — PIE

**Data:** 22/10/2026 (medição inicial) e 23/10/2026 (lentidão de Início e Comprar) · **Ambiente:** produção (VPS Hostinger KVM 2, 72.60.10.112, `srv953808`) · **Commit em produção:** `3e4ca1e` na medição inicial; `94cb791` ao final · **Modo:** leitura (SELECT, EXPLAIN, `docker stats`, logs). As escritas (VACUUM, conta de teste, role ociosa) foram feitas só com aprovação do dono; as demais mudanças entraram pelo deploy.

Legenda: **MEDIDO** = número obtido em execução em produção; **INFERIDO** = dedução a partir de código ou configuração, sem medição. As seções 1 e 2 descrevem o estado de 22/10/2026, antes das correções; o antes e depois está na §5.

## 1. Topologia (MEDIDO)

- VPS de 2 vCPU, 7,9 GB de RAM, sem swap e disco de 97 GB (58% em uso, 42 GB livres). Ela é **compartilhada** com outras 9 aplicações (bipae, fuseai, makucho, rebania, palmital, metalgest, tagflow, advocacia, fusesite), num total de 39 contêineres.
- MercadoFlow: 7 contêineres (`postgres`, `backend`, `cron`, `frontend`, `nginx`, `catalog-harvester`, `barcode-enricher`), todos com `mem_limit`. O acesso público passa pelo Nginx do host (TLS), que encaminha para `127.0.0.1:3300`.

| Contêiner | RAM usada / limite | CPU (amostra) |
|---|---|---|
| mercadoflow-postgres | 1008 MiB / 1,5 GiB | 0,04% |
| mercadoflow-backend | 458 MiB / 1 GiB | 0,51% |
| mercadoflow-cron | 476 MiB / 640 MiB | 0,18% |
| mercadoflow-catalog-harvester | 187 MiB / 384 MiB | 0% |
| mercadoflow-barcode-enricher | 31 MiB / 192 MiB | 0% |
| mercadoflow-frontend / nginx | 4 MiB / 64 MiB cada | 0% |

- Host: load average de 1,41 / 1,29 / 1,03; `vmstat` com 85–88% ocioso e **3% de steal**; pressão de CPU (PSI) `some avg300=6,98`; pressão de memória e de I/O próximas de 0. RAM: 4,0 GB disponíveis.
- Tempo de resposta pelo proxy interno: `/api/v1/health` 91 ms; `/health` 3 ms; home pública (TLS) 163 ms.
- Logs de 24 h: 1 erro no backend (assinatura HMAC do agente com relógio defasado em 321 s, rejeitada corretamente) e 1 erro no cron (ver PERF-03). Nenhum erro nos coletores nem no nginx.

## 2. Banco de dados (MEDIDO)

- Tamanho total de 4.125 MB, dos quais `product_enrichments` ocupa **2.816 MB** (heap de 627 MB e 2.188 MB de TOAST/índices, quase tudo de `raw_payload`/`attributes_json`), para 394 mil linhas.
- `state_price_observations` ocupa **379 MB com 0 linhas** e `state_price_daily` ocupa 27 MB com 0 linhas. É espaço morto deixado pela retenção (`LegacyStatePriceCleanupJob`): o autovacuum não devolve esse espaço ao sistema.
- `pg_stat_statements` (desde 06/10/2026) — consultas mais caras:

| # | Consulta | Chamadas | Média | Total | Origem |
|---|---|---|---|---|---|
| 1 | Tendência completa por produto (`sum(case when data_emissao >= ...)`) | 28 | **287 s** (pico de 1.219 s) | 8.046 s | `AdvancedAnalyticsService.applyCompleteTrend` |
| 2 | Fila de busca de foto (`select p.ean as gtin ...`) | 3.665 | 1,8 s | 6.713 s | `CatalogImageLookupService.pending` |
| 3 | `COPY product_enrichments` | 31 | 177 s | 5.475 s | `pg_dump` do deploy |
| 4 | `COPY state_price_observations` | 34 | 72 s | 2.455 s | `pg_dump` (tabela vazia, mas o dump varre os 379 MB) |

## 3. Achados e correções

| ID | Problema | Evidência | Correção | Antes → depois | Estado |
|---|---|---|---|---|---|
| PERF-01 | A tendência de produto levava até 20 min. Depois de 5 execuções, o JDBC passa a usar um plano genérico em que o `it.product_id = any(:ids)` (com 7.286 ids) não é tratado por hash. | Plano genérico forçado (`plan_cache_mode=force_generic_plan`): **cancelado após 60 s**. Reescrita com `join unnest(:ids)`: **301 ms** (`EXPLAIN ANALYZE`, mercado com mais notas, 180 dias). | `AdvancedAnalyticsService.java:538-544`: join com `unnest`, que dá o mesmo resultado. | > 60 s (média em produção de 287 s) → 0,3 s; **em produção depois do deploy: 303 ms** | VERIFICADO EM PRODUÇÃO |
| PERF-02 | A fila de foto varria 390 mil produtos a cada 5 min para achar 722 candidatos. | `EXPLAIN ANALYZE`: 2.449 ms, 1,58 milhão de páginas. Reescrita: 908 ms, 683 mil páginas. Conjunto de resultados idêntico (722 = 722, diferença 0 nos dois sentidos). | `CatalogImageLookupService.pending` parte dos sem imagem e dos sem enriquecimento; `V97__enrichments_without_image_index.sql` cria um índice parcial (cerca de 667 entradas). | Média em produção: 1.831 ms → **790 ms** (105 chamadas depois do deploy); o trecho "sem imagem" usa o índice V97 em 2,6 ms | VERIFICADO EM PRODUÇÃO |
| PERF-03 | O `DailyAggregationJob` falhava todas as noites: o `delete` `@Modifying` roda sem transação e o primeiro mercado derruba o job. | Log do cron: `InvalidDataAccessApiUsageException: No active transaction for update or delete query` em `DailyAggregationJob.java:54`. `sales_analytics` tem **0 linhas** em produção. Em 10 dias de log, 1 "Starting" e 0 "completed". | Uma transação por mercado e dia (`TransactionTemplate`), falhas isoladas e recálculo dos últimos 7 dias (notas atrasadas da fila offline do agente). Teste `DailyAggregationJobTest` (2 casos). | Série diária do painel (`salesTrend`) vazia → deve ser preenchida pelo job (desde o lote 3 às 02:00 de Brasília) | CORRIGIDO; conferir `select count(*) from sales_analytics` (não medido depois do deploy) |
| PERF-04 | 406 MB de espaço morto em `state_price_observations` e `state_price_daily` (0 linhas), que também pesam no `pg_dump` de cada deploy (72 s). | `pg_stat_user_tables`: `n_live_tup=0`, 379 MB e 27 MB. | `VACUUM FULL` nas duas tabelas (aprovado pelo dono; 212 ms + 79 ms, com `lock_timeout` de 5 s). | 379 MB + 27 MB → 64 kB + 24 kB; banco de 4.150 MB → **3.744 MB** | VERIFICADO EM PRODUÇÃO |
| PERF-05 | Mapa de visibilidade de `product_enrichments` só 45% atualizado (36.161 de 80.312 páginas): as varreduras só pelo índice vão ao heap (204 mil leituras de heap). | `pg_class.relallvisible`; último autovacuum em 20/10, com 47 mil tuplas mortas. | `VACUUM (ANALYZE, PARALLEL 0)` com `maintenance_work_mem=48MB` (aprovado; 1 min 43 s, não bloqueia). | 45% → **100%** das páginas visíveis | VERIFICADO EM PRODUÇÃO |
| PERF-06 | `CatalogImageRepairJob` nunca rodava: a classe é `@Profile("jobs")`, mas `CATALOG_IMAGE_REPAIR_ENABLED=true` está só no contêiner web. | `printenv` no cron: variável ausente; 0 menções no log do cron em 10 dias. `docker-compose.vps.yml:107-112`. | Lote 3 (`1f7e54c`): variáveis movidas para o `mercadoflow-cron`, o que ligou o job. Em 23/10 ele derrubou o desempenho do banco (PERF-11) e foi **desligado** em `c952666`. | ver PERF-11 | VERIFICADO EM PRODUÇÃO (desligado) |
| PERF-07 | Imagens antigas acumuladas: 2,35 GB recuperáveis (20%), com 5 imagens do backend e do frontend sem tag nas últimas 27 h. | `docker system df`. O host já tem `/etc/cron.d/docker-image-prune`. | Nenhuma: o prune do host já cobre. Monitorar. | — | ACEITO |
| PERF-08 | `data/catalog` ocupa 27 GB (fotos do catálogo), o maior consumidor do disco. | `du -sh data/*`. | Nenhuma nesta rodada: é dado do produto. Avaliar a deduplicação das fotos por hash. | — | OPORTUNIDADE |
| PERF-09 | Oito crons sem `zone`; o contêiner roda em UTC. O "ontem" dos jobs das 02:00 UTC é calculado às 23:00 de Brasília. | `printenv TZ` vazio; `date` em UTC; inventário (§jobs). | Decisão do dono: `zone = "America/Sao_Paulo"` nos 18 crons e "ontem" calculado em Brasília (lote 3, [lote3-tz](lotes/lote3-tz.md)). A agregação passou de 23:00 para 02:00 de Brasília. | `ScheduledCronZoneTest` | CORRIGIDO |
| PERF-10 | O contêiner do PostgreSQL tem `/dev/shm` de 64 MB (padrão do Docker), menor que `maintenance_work_mem=128MB`. O `VACUUM` paralelo falhou com "could not resize shared memory segment … No space left on device", e hash joins paralelos grandes podem falhar igual. | `df -h /dev/shm` no contêiner; erro reproduzido em 22/10 (1 ocorrência no log de 10 dias, a nossa) | `shm_size: 256m` no `mercadoflow-postgres` do compose. Isso **recria o contêiner do banco** no próximo deploy (alguns segundos fora do ar). | — | CORRIGIDO (`1f7e54c`, aprovado pelo dono) |
| PERF-11 | Lentidão de 23/10/2026: Início e Comprar com mais de 30 s. O `CatalogImageRepairJob`, ligado pela correção da PERF-06, varria os 2,8 GB de `product_enrichments` página por página. | Com o site parado, o job ocupava **~57 s de banco a cada 60 s**; o Postgres estava em **91% de CPU**. | `c952666`: `CATALOG_IMAGE_REPAIR_ENABLED=false` no compose e no deploy. O `barcode-enricher` já busca as ~670 fotos que faltam. Religar só com a consulta reescrita e medida. | CPU do Postgres: 91% → **< 1%** | VERIFICADO EM PRODUÇÃO; novo teste de Início e Comprar PENDENTE (dono) |
| OBS-01 | Não havia como achar a tela lenta sem entrar na conta do cliente. | — | `2c1a81b`: `SlowRequestLogFilter` registra toda requisição acima de 800 ms, com a rota (ids trocados por `{id}`), sem query string nem dado pessoal. | — | CORRIGIDO (`SlowRequestLogFilterTest`) |
| SEC-D/E | Conta de teste e role ociosa | — | Conta `INDUSTRY_USER` de teste desativada (`is_active=false`, reversível); `ALTER ROLE pdv2cloud_app NOLOGIN` (0 conexões antes). Aprovado pelo dono. | — | VERIFICADO EM PRODUÇÃO |

## 4. Backups e recuperação (MEDIDO)

**Antes (22/10):** `pg_dump -Fc -Z zstd:6` só no deploy (`deploy/deploy-web.sh:445-450`), 8 arquivos (2,5 GB) na mesma VPS, mais o backup semanal da Hostinger num nó externo (`br-cam-1-pbs`, últimos em 19/10 e 12/10). RPO de até 7 dias sem deploy.

**Depois (lote 3):** `deploy/backup-daily.sh`, cron às 03:00 de Brasília, guarda 14 dias em `backups/daily`, com baixa prioridade de CPU e disco e sem disputar o banco com um deploy. Primeira execução em produção: **459 MB, validado com `pg_restore -l`**. O RPO local passa a ser de 1 dia.

**Continua aberto:**
- a cópia diária fica na mesma VPS; a única cópia externa é a semanal da Hostinger;
- `pg_restore -l` só lista o conteúdo do arquivo; uma restauração completa num banco separado não foi testada.

## 5. Antes e depois (MEDIDO em produção)

| Medida | Antes | Depois | Fonte |
|---|---|---|---|
| Tendência de produto (média) | 287 s | 303 ms | PERF-01, `pg_stat_statements` |
| Fila de busca de foto (média) | 1.831 ms | 790 ms (105 chamadas) | PERF-02 |
| Tamanho do banco | 4.150 MB | 3.744 MB | PERF-04 (`VACUUM FULL`) |
| Visibilidade de `product_enrichments` | 45% | 100% | PERF-05 |
| CPU do Postgres com o job de reparo ligado | 91% (~57 s de banco a cada 60 s) | < 1% | PERF-11 |
| Backup | só no deploy (RPO até 7 dias) | diário, 459 MB | §4 |

O tempo das telas Início e Comprar depois de desligar o job **não foi medido**. Antes passava de 30 s; fica como pendência do dono. A partir de `2c1a81b`, o log do backend registra toda requisição acima de 800 ms, o que serve de base para essa medida.

## 6. Ganhos estimados que não foram medidos (INFERIDO)

- PERF-01: cada uso da tela de desempenho de produtos deixa de prender uma conexão do pool (máximo de 8) por minutos, o que deve reduzir a lentidão percebida por outros usuários enquanto a consulta roda.
- PERF-02: cerca de 288 consultas por dia × 1,5 s a menos ≈ 7 min de CPU de banco por dia, e menos páginas da tabela de 2,8 GB expulsando dados úteis do `shared_buffers` (384 MB).
- A comparação depois do deploy foi feita com as médias de `pg_stat_statements` (§5). Uma nova rodada deve repetir as mesmas consultas (`pg_stat_statements_reset()` só com aprovação).
- Lição da PERF-11: antes de ligar um job que varre tabela grande, medir a consulta (`EXPLAIN`) e a CPU do banco.
