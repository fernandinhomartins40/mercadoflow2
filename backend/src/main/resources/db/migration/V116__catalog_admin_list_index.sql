-- Lista do catálogo no superadmin: medido em 25/12/2026 com 444 mil fichas, a tela passava
-- de 30 s (ordenava o catálogo inteiro) e só a contagem levava 12 s.
--
-- Sem CONCURRENTLY, como em V39 e V97: o Flyway roda na transação.

create index if not exists idx_product_enrichments_recent
    on product_enrichments (fetched_at desc, id desc);

-- Mesma folga de products (V86): sem vacuum frequente a contagem lê a tabela inteira do disco.
alter table product_enrichments set (autovacuum_vacuum_scale_factor = 0.02);
