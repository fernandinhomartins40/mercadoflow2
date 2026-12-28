package com.pdv2cloud.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Fila da busca de foto sob demanda (scripts/catalog/product_image_lookup_service.py).
 * Entra na fila todo produto com código de barras de verdade e sem imagem no
 * catálogo — na prática, o que chegou por um mercado (Confere ou PDV) antes de
 * qualquer coletor trazê-lo.
 */
@Service
public class CatalogImageLookupService {

    /** Espera, em dias, antes de procurar de novo um produto não encontrado: 2, 4, 8, 16, 30, 30... */
    static final int MAX_RETRY_DAYS = 30;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private CatalogImageUrlResolver catalogImageUrlResolver;

    /** De quanto em quanto tempo o catálogo inteiro é conferido; entre uma e outra, só os produtos novos. */
    static final Duration FULL_SCAN_EVERY = Duration.ofHours(12);
    /** Folga maior que FULL_SCAN_EVERY: nenhum produto novo escapa entre duas conferências completas. */
    static final int RECENT_DAYS = 2;

    /** A primeira conferência completa espera uma hora, para não disputar com a subida do sistema. */
    private volatile Instant nextFullScan = Instant.now().plus(Duration.ofHours(1));

    @Transactional(readOnly = true)
    public List<Map<String, Object>> pending(int limit) {
        if (Instant.now().isBefore(nextFullScan)) {
            return pending(limit, false);
        }
        List<Map<String, Object>> rows = pending(limit, true);
        // Página cheia: ainda há fila, a próxima consulta continua completa.
        if (rows.size() < Math.max(1, Math.min(limit, 500))) {
            nextFullScan = Instant.now().plus(FULL_SCAN_EVERY);
        }
        return rows;
    }

    List<Map<String, Object>> pending(int limit, boolean fullScan) {
        int safeLimit = Math.max(1, Math.min(limit, 500));
        // EAN iniciado em 2 é código interno da loja (pesáveis, etiqueta de balança):
        // não existe em outro mercado, então nem entra na fila.
        // Parte dos poucos sem imagem (índice parcial de V97) e dos sem enriquecimento.
        // Achar estes no catálogo inteiro custava 12 s a cada 5 minutos (28/12/2026, 445 mil
        // produtos): no dia a dia basta olhar os criados há pouco (índice de V118).
        return jdbc.queryForList(
            """
            with pending as (
                select e.product_id from product_enrichments e
                 where coalesce(e.image_storage_key, '') = ''
                union
                select p.id from products p
                 where not exists (select 1 from product_enrichments e where e.product_id = p.id)
                   %s
            )
            select p.ean as gtin, p.name as name
              from pending
              join products p on p.id = pending.product_id
              left join product_image_lookups l on l.product_id = p.id
             where p.ean ~ '^[0-9]{8,14}$'
               and p.ean !~ '^0*2[0-9]{12}$'
               and (l.product_id is null or l.next_attempt_at <= now())
             order by p.last_seen_at desc nulls last, p.created_at desc
             limit ?
            """.formatted(fullScan ? "" : "and p.created_at >= now() - interval '" + RECENT_DAYS + " days'"),
            safeLimit
        );
    }

    /**
     * Produto do mercado sem código de barras (código interno ou só descrição) e sem
     * foto: hortifrúti, açougue, padaria. Recebe foto genérica casada pelo nome.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> pendingGeneric(int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 500));
        return jdbc.queryForList(
            """
            select p.id::text as id, p.name as name
              from products p
              left join product_image_lookups l on l.product_id = p.id
             where p.identity_type <> 'GTIN'
               and coalesce(p.image_url, '') = ''
               and coalesce(p.name, '') <> ''
               and (l.product_id is null or l.next_attempt_at <= now())
             order by p.last_seen_at desc nulls last, p.created_at desc
             limit ?
            """,
            safeLimit
        );
    }

    /** Liga a foto genérica ao produto; não troca foto que o produto já tenha. */
    @Transactional
    public int assignGeneric(List<Map<String, String>> items) {
        int updated = 0;
        for (Map<String, String> item : items == null ? List.<Map<String, String>>of() : items) {
            String key = item.get("storageKey");
            String productId = item.get("productId");
            if (key == null || productId == null || !key.matches("^products/generic-[a-z0-9-]+\\.jpg$")) {
                continue;
            }
            updated += jdbc.update(
                "update products set image_url = ? where id = ?::uuid and coalesce(image_url, '') = '' and identity_type <> 'GTIN'",
                catalogImageUrlResolver.managedUrl(key),
                productId
            );
        }
        return updated;
    }

    @Transactional
    public int markGenericNotFound(List<String> productIds) {
        List<String> clean = new ArrayList<>();
        for (String id : productIds == null ? List.<String>of() : productIds) {
            if (id != null && id.matches("^[0-9a-fA-F-]{36}$")) {
                clean.add(id);
            }
        }
        if (clean.isEmpty()) {
            return 0;
        }
        return jdbc.update(
            """
            insert into product_image_lookups (product_id, attempts, last_attempt_at, next_attempt_at)
            select p.id, 1, now(), now() + interval '2 days'
              from products p
             where p.id = any (?::uuid[])
            on conflict (product_id) do update
               set attempts = product_image_lookups.attempts + 1,
                   last_attempt_at = now(),
                   next_attempt_at = now() + make_interval(days => least(?, (2 ^ least(product_image_lookups.attempts + 1, 10))::int))
            """,
            ps -> {
                ps.setArray(1, ps.getConnection().createArrayOf("text", clean.toArray()));
                ps.setInt(2, MAX_RETRY_DAYS);
            }
        );
    }

    @Transactional
    public int markNotFound(List<String> gtins) {
        List<String> clean = new ArrayList<>();
        for (String gtin : gtins == null ? List.<String>of() : gtins) {
            if (gtin != null && gtin.matches("^[0-9]{8,14}$")) {
                clean.add(gtin);
            }
        }
        if (clean.isEmpty()) {
            return 0;
        }
        return jdbc.update(
            """
            insert into product_image_lookups (product_id, attempts, last_attempt_at, next_attempt_at)
            select p.id, 1, now(), now() + interval '2 days'
              from products p
             where p.ean = any (?)
            on conflict (product_id) do update
               set attempts = product_image_lookups.attempts + 1,
                   last_attempt_at = now(),
                   next_attempt_at = now() + make_interval(days => least(?, (2 ^ least(product_image_lookups.attempts + 1, 10))::int))
            """,
            ps -> {
                ps.setArray(1, ps.getConnection().createArrayOf("text", clean.toArray()));
                ps.setInt(2, MAX_RETRY_DAYS);
            }
        );
    }
}
