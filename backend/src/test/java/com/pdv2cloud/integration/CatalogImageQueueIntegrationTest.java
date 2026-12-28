package com.pdv2cloud.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pdv2cloud.service.CatalogImageLookupService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.util.ReflectionTestUtils;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Fila da busca de foto: no dia a dia só os produtos novos; duas vezes ao dia, o catálogo inteiro. */
@Testcontainers(disabledWithoutDocker = true)
class CatalogImageQueueIntegrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");
    private static JdbcTemplate jdbc;

    @BeforeAll
    static void migrate() {
        Flyway.configure().dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
            .locations("classpath:db/migration").load().migrate();
        jdbc = new JdbcTemplate(new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
    }

    private static void produto(String ean, int diasAtras, boolean fichaSemFoto) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into products (id, ean, name, identity_type, created_at) values (?, ?, ?, 'GTIN', now() - make_interval(days => ?))",
            id, ean, "Produto " + ean, diasAtras);
        if (fichaSemFoto) {
            jdbc.update("insert into product_enrichments (id, product_id, provider, canonical_name, fetched_at) values (?, ?, 'TESTE', 'x', now())",
                UUID.randomUUID(), id);
        }
    }

    private static List<String> codigos(List<Map<String, Object>> linhas) {
        return linhas.stream().map(l -> String.valueOf(l.get("gtin"))).toList();
    }

    @Test
    void produtoNovoEntraLogoEAntigoNaConferenciaCompleta() {
        produto("7890000000011", 0, false);
        produto("7890000000028", 30, false);
        produto("7890000000035", 30, true);
        CatalogImageLookupService fila = new CatalogImageLookupService();
        ReflectionTestUtils.setField(fila, "jdbc", jdbc);

        assertThat(codigos(fila.pending(50))).containsExactlyInAnyOrder("7890000000011", "7890000000035");
        ReflectionTestUtils.setField(fila, "nextFullScan", java.time.Instant.EPOCH);
        // Página cheia não encerra a conferência completa.
        assertThat(fila.pending(1)).hasSize(1);
        assertThat(codigos(fila.pending(50))).containsExactlyInAnyOrder("7890000000011", "7890000000028", "7890000000035");
        assertThat(codigos(fila.pending(50))).hasSize(2);
    }
}
