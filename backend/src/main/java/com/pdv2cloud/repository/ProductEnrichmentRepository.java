package com.pdv2cloud.repository;

import com.pdv2cloud.model.entity.ProductEnrichment;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductEnrichmentRepository extends JpaRepository<ProductEnrichment, UUID> {
    Optional<ProductEnrichment> findTopByProduct_IdOrderByFetchedAtDesc(UUID productId);
    List<ProductEnrichment> findAllByProduct_IdOrderByFetchedAtDesc(UUID productId);
    List<ProductEnrichment> findAllByProduct_EanInOrderByFetchedAtDesc(Collection<String> eans);
    Optional<ProductEnrichment> findTopByImageStorageKeyOrderByFetchedAtDesc(String imageStorageKey);

    // Cada produto tem uma ficha só (uk_product_enrichments_product, V19): sem
    // "distinct on", a página sai do índice por data em vez de ordenar o catálogo inteiro.
    @Query(
        value = """
            select pe.*
            from product_enrichments pe
            join products p on p.id = pe.product_id
            where (:provider = '' or lower(pe.provider) = :provider)
              and (
                :brandPattern = ''
                or lower(coalesce(pe.brand, '')) like :brandPattern
                or lower(coalesce(p.brand, '')) like :brandPattern
              )
              and (
                :categoryPattern = ''
                or lower(coalesce(pe.category, '')) like :categoryPattern
                or lower(coalesce(p.category, '')) like :categoryPattern
              )
              and (
                :imageStatus = ''
                or (
                  :imageStatus = 'WITH_IMAGE'
                  and (
                    coalesce(pe.image_storage_key, '') <> ''
                    or coalesce(pe.image_url, '') <> ''
                  )
                )
                or (
                  :imageStatus = 'WITHOUT_IMAGE'
                  and coalesce(pe.image_storage_key, '') = ''
                  and coalesce(pe.image_url, '') = ''
                )
              )
              and (
                :searchPattern = ''
                or lower(coalesce(pe.canonical_name, '')) like :searchPattern
                or lower(coalesce(pe.brand, '')) like :searchPattern
                or lower(coalesce(p.name, '')) like :searchPattern
                or lower(coalesce(p.ean, '')) like :searchPattern
              )
            order by pe.fetched_at desc, pe.id desc
            """,
        countQuery = """
            select count(*)
            from product_enrichments pe
            join products p on p.id = pe.product_id
            where (:provider = '' or lower(pe.provider) = :provider)
              and (
                :brandPattern = ''
                or lower(coalesce(pe.brand, '')) like :brandPattern
                or lower(coalesce(p.brand, '')) like :brandPattern
              )
              and (
                :categoryPattern = ''
                or lower(coalesce(pe.category, '')) like :categoryPattern
                or lower(coalesce(p.category, '')) like :categoryPattern
              )
              and (
                :imageStatus = ''
                or (
                  :imageStatus = 'WITH_IMAGE'
                  and (
                    coalesce(pe.image_storage_key, '') <> ''
                    or coalesce(pe.image_url, '') <> ''
                  )
                )
                or (
                  :imageStatus = 'WITHOUT_IMAGE'
                  and coalesce(pe.image_storage_key, '') = ''
                  and coalesce(pe.image_url, '') = ''
                )
              )
              and (
                :searchPattern = ''
                or lower(coalesce(pe.canonical_name, '')) like :searchPattern
                or lower(coalesce(pe.brand, '')) like :searchPattern
                or lower(coalesce(p.name, '')) like :searchPattern
                or lower(coalesce(p.ean, '')) like :searchPattern
              )
            """,
        nativeQuery = true
    )
    Page<ProductEnrichment> searchLatestCatalogForAdmin(
        @Param("provider") String provider,
        @Param("brandPattern") String brandPattern,
        @Param("categoryPattern") String categoryPattern,
        @Param("imageStatus") String imageStatus,
        @Param("searchPattern") String searchPattern,
        Pageable pageable
    );
}
