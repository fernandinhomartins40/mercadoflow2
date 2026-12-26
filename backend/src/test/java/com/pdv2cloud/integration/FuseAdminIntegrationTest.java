package com.pdv2cloud.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * O Fuse Control de ponta a ponta: sobe a aplicação inteira com um PostgreSQL de
 * verdade e chama as telas do superadmin pela porta assinada. Sem Docker é pulado
 * (roda no CI).
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FuseAdminIntegrationTest {

    private static final String CHAVE = "chave-de-teste-0123456789abcdef0123456789";

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    @DynamicPropertySource
    static void propriedades(DynamicPropertyRegistry r) {
        r.add("DATABASE_URL", POSTGRES::getJdbcUrl);
        r.add("DATABASE_USER", POSTGRES::getUsername);
        r.add("DATABASE_PASSWORD", POSTGRES::getPassword);
        r.add("JWT_SECRET", () -> "c2VncmVkby1kZS10ZXN0ZS1zZWdyZWRvLWRlLXRlc3RlLXNlZ3JlZG8tZGUtdGVzdGUtc2VncmVkby1kZS10ZXN0ZS1zZWdyZWRv");
        r.add("FUSE_ADMIN_KEY", () -> CHAVE);
    }

    @LocalServerPort
    private int porta;

    @Autowired
    private JdbcTemplate jdbc;

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newHttpClient();
    private final UUID mercado = UUID.randomUUID();
    private final UUID usuario = UUID.randomUUID();

    @BeforeEach
    void massa() {
        jdbc.update("insert into users (id, email, password, name, role, is_active, created_at) values (?, ?, 'x', 'Dono', 'SUPER_ADMIN', true, now())"
            + " on conflict (email) do nothing", UUID.randomUUID(), "dono@teste.com");
        jdbc.update("insert into markets (id, name, plan_type, billing_status, is_active, created_at) values (?, 'Mercado Teste', 'FREE', 'ACTIVE', true, now())", mercado);
        jdbc.update("insert into users (id, email, password, name, role, market_id, is_active, created_at) values (?, ?, 'x', 'Ana', 'MARKET_OWNER', ?, true, now())",
            usuario, usuario + "@teste.com", mercado);
    }

    private HttpResponse<String> chamar(String metodo, String caminho, Object corpo) throws Exception {
        String cru = corpo == null ? "" : json.writeValueAsString(corpo);
        String ts = String.valueOf(System.currentTimeMillis());
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(CHAVE.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        String completo = "/fuse-admin/v1" + caminho;
        String assinatura = HexFormat.of().formatHex(mac.doFinal((ts + "\n" + metodo + "\n" + completo + "\n" + cru).getBytes(StandardCharsets.UTF_8)));
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + porta + "/api" + completo))
            .header("X-Fuse-Timestamp", ts).header("X-Fuse-Signature", assinatura).header("Content-Type", "application/json")
            .method(metodo, HttpRequest.BodyPublishers.ofString(cru)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode ok(String metodo, String caminho, Object corpo) throws Exception {
        HttpResponse<String> r = chamar(metodo, caminho, corpo);
        assertThat(r.statusCode()).as(metodo + " " + caminho + ": " + r.body()).isBetween(200, 299);
        return r.body().isBlank() ? json.nullNode() : json.readTree(r.body());
    }

    @Test
    void rotasComuns() throws Exception {
        assertThat(ok("GET", "/capabilities", null).get("app").asText()).isEqualTo("mercadoflow");
        assertThat(ok("GET", "/health", null).get("ok").asBoolean()).isTrue();
        assertThat(ok("GET", "/metrics/summary?from=2020-01-01T00:00:00Z&to=2100-01-01T00:00:00Z", null).get("signups").asLong()).isPositive();
        assertThat(ok("GET", "/billing/subscriptions", null).get("subscriptions").isArray()).isTrue();

        JsonNode lista = ok("GET", "/users?q=" + usuario, null);
        assertThat(lista.get("total").asInt()).isEqualTo(1);
        assertThat(ok("GET", "/users?q=dono%40teste.com", null).get("total").asInt()).isZero();
        assertThat(chamar("GET", "/users/" + UUID.randomUUID(), null).statusCode()).isEqualTo(404);

        assertThat(ok("POST", "/users/" + usuario + "/actions", Map.of("action", "block", "reason", "teste")).get("user").get("status").asText()).isEqualTo("blocked");
        assertThat(ok("POST", "/users/" + usuario + "/actions", Map.of("action", "unblock", "reason", "teste")).get("user").get("status").asText()).isEqualTo("active");
        assertThat(ok("POST", "/users/" + usuario + "/actions", Map.of("action", "set_plan", "plan", "ESSENCIAL", "reason", "teste")).get("user").get("plan").asText()).isEqualTo("ESSENCIAL");
        assertThat(ok("GET", "/billing/subscriptions?status=active", null).get("subscriptions").size()).isPositive();
        assertThat(chamar("POST", "/users/" + usuario + "/actions", Map.of("action", "block")).statusCode()).isEqualTo(400);
    }

    @Test
    void telasDoSuperadminRespondem() throws Exception {
        String m = mercado.toString();
        for (String rota : new String[] {"/overview", "/users?size=5", "/markets?size=5", "/catalog/products?size=5", "/catalog/crawler/monitor",
            "/catalog/crawler/jobs", "/subscriptions", "/subscriptions/overview", "/subscriptions/plans", "/subscriptions/catalog",
            "/subscriptions/contracts", "/subscriptions/receivables", "/subscriptions/suspected-networks", "/subscriptions/" + m + "/usage",
            "/billing/revenue", "/billing/exceptions", "/billing/accounts/" + m, "/billing/templates", "/billing/features", "/billing/addons",
            "/billing/exits", "/billing/settings", "/crm/customers", "/crm/customers/" + m, "/crm/tasks", "/crm/dunning/rules", "/crm/dunning/logs",
            "/ai/overview", "/ai/autonomy", "/ai/whatsapp", "/ai/orders", "/ai/usage", "/ai/audit", "/confere/settings", "/confere/plans",
            "/confere/orders", "/confere/accounts", "/art/themes", "/art/meta", "/art/api-keys", "/commerce/overview", "/commerce/sellers",
            "/industry/industries", "/industry/plans", "/industry/policy", "/industry/billing", "/partners"}) {
            HttpResponse<String> r = chamar("GET", "/internal/super-admin" + rota, null);
            assertThat(r.statusCode()).as(rota + ": " + r.body()).isEqualTo(200);
        }
        assertThat(chamar("GET", "/internal/super-admin/crm/export/customers", null).headers().firstValue("content-type").orElse("")).contains("csv");
        ok("PATCH", "/internal/super-admin/markets/" + m, Map.of("name", "Mercado Renomeado"));
        assertThat(jdbc.queryForObject("select name from markets where id = ?", String.class, mercado)).isEqualTo("Mercado Renomeado");
    }

    @Test
    void catalogoListaFiltraEOrdena() throws Exception {
        String marca = "marca" + UUID.randomUUID().toString().substring(0, 8);
        for (int i = 0; i < 3; i++) {
            UUID produto = UUID.randomUUID();
            jdbc.update("insert into products (id, name, brand, identity_type, created_at) values (?, ?, ?, 'GTIN', now())", produto, "Produto " + i, marca);
            jdbc.update("insert into product_enrichments (id, product_id, provider, brand, canonical_name, fetched_at) values (?, ?, 'TESTE', ?, ?, now() - make_interval(days => ?))",
                UUID.randomUUID(), produto, marca, "Produto " + i, i);
        }
        String base = "/internal/super-admin/catalog/products?size=2&brand=" + marca;
        JsonNode p1 = ok("GET", base, null);
        assertThat(p1.get("content").findValuesAsText("canonicalName")).containsExactly("Produto 0", "Produto 1");
        assertThat(p1.toString()).contains("\"totalElements\":3");
        assertThat(ok("GET", base + "&page=1", null).get("content").findValuesAsText("canonicalName")).containsExactly("Produto 2");
        assertThat(ok("GET", base + "&provider=outro", null).get("content")).isEmpty();
        assertThat(ok("GET", base + "&provider=teste", null).get("content")).hasSize(2);
    }

    @Test
    void precosPorEstadoComESemFonte() throws Exception {
        String gtin = "7891000100103";
        ok("POST", "/internal/state-prices/import", Map.of("provider", "FONTE_TESTE", "name", "Fonte de teste", "stateCode", "PR",
            "observations", java.util.List.of(Map.of("productName", "Leite de teste", "gtin", gtin, "price", 5.5, "observedState", "PR", "observedCity", "Curitiba", "observedStore", "Loja"))));
        for (String filtro : new String[] {"", "?provider=", "?provider=FONTE_TESTE", "?provider=fonte_teste&state=pr"}) {
            assertThat(ok("GET", "/internal/state-prices/products" + filtro, null).get("content")).as(filtro).hasSize(1);
        }
        assertThat(ok("GET", "/internal/state-prices/products?provider=OUTRA", null).get("content")).isEmpty();
    }

    @Test
    void portaFechadaParaOResto() throws Exception {
        assertThat(chamar("POST", "/internal/super-admin/auth/login", Map.of()).statusCode()).isEqualTo(404);
        assertThat(chamar("GET", "/internal/markets/" + mercado, null).statusCode()).isEqualTo(404);
        HttpResponse<String> direto = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + porta + "/api/v1/super-admin/fuse-v1/users")).build(),
            HttpResponse.BodyHandlers.ofString());
        assertThat(direto.statusCode()).isIn(401, 403);
    }
}
