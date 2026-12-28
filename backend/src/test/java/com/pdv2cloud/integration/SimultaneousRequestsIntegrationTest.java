package com.pdv2cloud.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.pdv2cloud.security.CustomUserDetailsService;
import com.pdv2cloud.security.JwtTokenProvider;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Abrir o painel dispara ~20 pedidos de uma vez. Em 28/12/2026 cada pedido
 * prendia uma conexão até o fim e pedia uma segunda: com 8 pedidos, ninguém
 * andava até estourar os 30 s de espera, e as fotos ficavam na mesma fila.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SimultaneousRequestsIntegrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    @DynamicPropertySource
    static void propriedades(DynamicPropertyRegistry r) {
        r.add("DATABASE_URL", POSTGRES::getJdbcUrl);
        r.add("DATABASE_USER", POSTGRES::getUsername);
        r.add("DATABASE_PASSWORD", POSTGRES::getPassword);
        r.add("JWT_SECRET", () -> "c2VncmVkby1kZS10ZXN0ZS1zZWdyZWRvLWRlLXRlc3RlLXNlZ3JlZG8tZGUtdGVzdGUtc2VncmVkby1kZS10ZXN0ZS1zZWdyZWRv");
        r.add("spring.datasource.hikari.maximum-pool-size", () -> 8);
        r.add("spring.datasource.hikari.connection-timeout", () -> 5000);
    }

    @LocalServerPort
    private int porta;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtTokenProvider tokens;
    @Autowired
    private CustomUserDetailsService users;

    @Test
    void rajadaDoPainelNaoTravaAsConexoes() throws Exception {
        UUID mercado = UUID.randomUUID();
        String email = mercado + "@teste.com";
        jdbc.update("insert into markets (id, name, plan_type, billing_status, is_active, created_at) values (?, 'Mercado Teste', 'FREE', 'ACTIVE', true, now())", mercado);
        jdbc.update("insert into users (id, email, password, name, role, market_id, is_active, created_at) values (?, ?, 'x', 'Ana', 'MARKET_OWNER', ?, true, now())",
            UUID.randomUUID(), email, mercado);
        var dono = users.loadUserByUsername(email);
        String token = tokens.generateToken(new UsernamePasswordAuthenticationToken(dono, null, dono.getAuthorities()), 600_000);

        List<String> rotas = List.of("/analytics/cost-coverage", "/analytics/operation?period=dia", "/analytics/operation?period=mes",
            "/subscription", "/copilot/decisions?view=abertas", "/capital/scoreboard", "/capital/giro", "/shopping-list");
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
        for (String r : rotas) {
            get(http, mercado, r, token).join();
        }

        long inicio = System.nanoTime();
        List<CompletableFuture<HttpResponse<String>>> todos = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            rotas.forEach(r -> todos.add(get(http, mercado, r, token)));
        }
        Map<Integer, Integer> porStatus = new TreeMap<>();
        todos.forEach(f -> porStatus.merge(f.join().statusCode(), 1, Integer::sum));
        long ms = (System.nanoTime() - inicio) / 1_000_000;
        System.out.println("RAJADA " + todos.size() + " pedidos em " + ms + " ms, respostas " + porStatus);
        assertThat(porStatus).containsOnlyKeys(200);
        assertThat(ms).as("sem espera por conexão").isLessThan(4000);
    }

    private CompletableFuture<HttpResponse<String>> get(HttpClient http, UUID mercado, String rota, String token) {
        return http.sendAsync(HttpRequest.newBuilder(URI.create("http://localhost:" + porta + "/api/v1/markets/" + mercado + rota))
            .header("Authorization", "Bearer " + token).build(), HttpResponse.BodyHandlers.ofString());
    }
}
