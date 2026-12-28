-- Fila da busca de foto (CatalogImageLookupService): a cada 5 minutos ela lia o catálogo
-- inteiro. Medido em 28/12/2026, com 445 mil produtos: 12 s para achar 69 sem ficha e
-- 1,2 s para não achar nenhum sem código de barras. Era a maior carga do banco.
--
-- Sem CONCURRENTLY, como em V39 e V97: o Flyway roda na transação.
create index if not exists idx_products_created_at on products (created_at);

create index if not exists idx_products_generic_without_image on products (id)
    where identity_type <> 'GTIN' and coalesce(image_url, '') = '' and coalesce(name, '') <> '';
