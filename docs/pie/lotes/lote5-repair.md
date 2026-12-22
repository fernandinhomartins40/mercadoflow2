# Lote 5 — reparo de fotos do catálogo (agente "repair")

## O que o reparo faz de fato

`CatalogImageRepairService.executeRepair` (agendado pelo `CatalogImageRepairJob` e chamado à mão por
`SuperAdminService.repairCatalogImages` → `runManualRepair`) **não** procura produto sem foto. Ele pega
todo enriquecimento com `image_storage_key` preenchido (~396 mil dos ~397 mil), confere no disco se o
arquivo existe (`CatalogImageStorageService.hasStoredImage`, um `stat`) e só baixa de novo o que sumiu
(`ensureManagedImageAvailable`). O critério é o arquivo, então não há como filtrar no banco: o índice
parcial da V97 (sem chave) não serve para ele. Foto que falta de verdade é trabalho do barcode-enricher.

A consulta antiga era `findLatestWithImageStorageKeyForRepair` (JPQL): carregava a entidade inteira
(com `raw_payload` e `attributes_json`, TOAST) e paginava com OFFSET por `fetched_at desc`. Na VPS
(`BATCH_SIZE=300`, `MAX_ITEMS_PER_RUN=250000`) eram ~833 páginas com OFFSET crescente: cada página
percorre todas as anteriores no índice da V53 e lê o heap delas, ou seja, ~100 milhões de tuplas visitadas
por disparo, além de destostar 300 payloads por página.

**A consulta com `DISTINCT ON` citada na medição não é do reparo.** É a listagem do catálogo
(`ProductEnrichmentRepository.searchLatestCatalogForAdmin`, chamada por `ProductCatalogService.listCatalogProducts`,
em `GET /v1/super-admin/catalog/products` e `GET /v1/admin/catalog/products`; usada pela tela AdminCatalog e
pelo `scripts/catalog/barcode_enrichment_service.py`, que pagina esse endpoint, 20 páginas × 100 por padrão).
Não mexi nela (escopo diferente, tela em uso); fica como pendência abaixo.

## Correção

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| Busca de candidatos | Nova consulta com 3 colunas (`product_id, image_url, image_storage_key`), `product_id > :último`, `order by product_id limit :lote`. Usa o índice único `uk_product_enrichments_product` (V19); nada de OFFSET, DISTINCT ON, `*` nem colunas TOAST. Consulta antiga removida do repositório. | `repository/CatalogImageRepairStore.java` (novo), `repository/ProductEnrichmentRepository.java` | `CatalogImageRepairServiceTest.consultaDeCandidatosEhLeveEPorChave`, `paginaPorChaveUsandoOUltimoProductIdDoLote` | feito |
| Janela incremental do agendado | Cada disparo retoma do `product_id` guardado, confere no máximo **20 000** itens (`SCHEDULED_MAX_ITEMS_CAP`, vale mesmo com `MAX_ITEMS_PER_RUN=250000` da VPS) e grava onde parou. Ao chegar ao fim zera o cursor e começa outra volta. | `service/CatalogImageRepairService.java`, `db/migration/V109__catalog_image_repair_cursor.sql` | `agendadoRespeitaOTetoMesmoComMaxItemsDeProducao` (20 consultas de 1000, cursor = 20000º id), `agendadoRetomaDoCursorEZeraAoChegarAoFim`, `ultimoLotePedeSoOQueFaltaParaOTeto` | feito |
| Caminho manual do superadmin | Mesmo código (`executeRepair`), agora com a consulta leve e por chave. Sempre começa do início e não toca no cursor do agendado; limites de antes (lote 10–1000, até 250 000 itens). | `service/CatalogImageRepairService.java` | `paginaPorChave...` verifica que o manual não grava cursor; `baixaDeNovoSoOQueSumiuDoDisco` | feito |
| Job | **Continua desligado** (`CATALOG_IMAGE_REPAIR_ENABLED=false`). Nada alterado em compose/deploy. | — | — | aguardando medição |
| Medição | EXPLAIN antigo x novo em `scratchpad/repair/compare.sql` (não acessei a VPS). | scratchpad | — | coordenador roda |
| Suíte | `mvn -B test` na cópia `$S/repair` | — | BUILD SUCCESS: 588 testes, 0 falhas, 0 erros, 7 ignorados (linha de base 582 + 6 novos) | feito |

## SQL novo

```sql
select pe.product_id, pe.image_url, pe.image_storage_key
from product_enrichments pe
where pe.product_id > :afterProductId          -- 00000000-... na primeira janela
  and coalesce(pe.image_storage_key, '') <> ''
  and (:provider = '' or pe.provider = :provider)
order by pe.product_id
limit :limit;                                   -- lote (300 na VPS)
```

## Custo esperado

- Por lote: `Limit -> Index Scan using uk_product_enrichments_product` com `Index Cond (product_id > …)`;
  ~300 entradas de índice + ~300 leituras de heap (99,8% das linhas passam no filtro), sem Sort e sem TOAST.
  Na ordem de poucos ms por lote e **não cresce** com a posição na tabela (o OFFSET crescia).
- Por disparo agendado: 20 000 itens = ~67 lotes de 300 → algo como 0,2–1 s de banco no total, mais os
  `stat` no disco. Volta completa em ~20 disparos (~5 dias com o intervalo de 6 h).
- Antes: até 833 páginas com OFFSET de 0 a 249 700 sobre a entidade inteira; medido ~850 ms por página.
- Não criei índice novo: o único de `product_id` já atende a ordem e o filtro. Um índice coberto
  (`include (image_url, image_storage_key)`) daria index-only scan, mas custaria dezenas de MB para
  economizar algo que já deve ser barato; só vale se a medição mostrar heap lento.

## O que o coordenador deve medir (produção)

1. `psql -f compare.sql` (só EXPLAIN). Conferir que a consulta nova usa `uk_product_enrichments_product`,
   sem `Sort` nem `Seq Scan`, e que o custo das duas janelas (início e meio) é parecido.
2. Opcional, ainda só leitura: trocar por `EXPLAIN (ANALYZE, BUFFERS)` nas consultas novas e na antiga
   com OFFSET 249700. Esperado: nova em ms com poucas centenas de buffers; antiga em centenas de ms.
3. Depois do deploy (a V109 só cria a tabela do cursor), religar com `CATALOG_IMAGE_REPAIR_ENABLED=true`
   e olhar no `pg_stat_statements` o `mean_exec_time`/`calls` da consulta
   `select pe.product_id, pe.image_url, pe.image_storage_key ...` e o log
   `Scheduled catalog image repair finished ... scanned=20000`; `select * from catalog_image_repair_cursor`
   deve avançar a cada disparo.

## Pendências

- `searchLatestCatalogForAdmin` (DISTINCT ON sobre a tabela inteira, `pe.*` com TOAST, `count(distinct)`):
  é a listagem do catálogo e o que de fato aparece com ~850 ms. Precisa do mesmo tratamento (projeção sem
  `raw_payload`/`attributes_json` e, como há um enriquecimento por produto desde a V19, tirar o DISTINCT ON;
  para `WITHOUT_IMAGE`, partir do índice da V97). Fora do escopo deste lote por ser outra tela/endpoint.
- Índice `idx_pe_fetched_at_com_imagem` (V53) ficou sem uso pelo reparo. Não removi (nada destrutivo);
  conferir `idx_scan` em `pg_stat_user_indexes` antes de decidir.
