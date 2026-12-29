package com.pdv2cloud.service.billing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/** Aviso ao painel de campanhas: só conta criada pelo site, só os campos combinados. */
class SalesPanelServiceTest {

    private final NamedParameterJdbcTemplate jdbc = mock(NamedParameterJdbcTemplate.class);
    private final UUID market = UUID.randomUUID();
    private final List<JsonNode> received = new CopyOnWriteArrayList<>();
    private final List<String> auth = new CopyOnWriteArrayList<>();
    private final List<Integer> answers = new ArrayList<>();
    private HttpServer server;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/evento", x -> {
            received.add(new ObjectMapper().readTree(x.getRequestBody()));
            auth.add(x.getRequestHeaders().getFirst("Authorization"));
            x.sendResponseHeaders(answers.isEmpty() ? 200 : answers.remove(0), -1);
            x.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private SalesPanelService service(String key) {
        SalesPanelService s = new SalesPanelService(jdbc, "http://127.0.0.1:" + server.getAddress().getPort() + "/evento",
            key, "https://mercadoflow.com");
        s.pauseMs = 1;
        return s;
    }

    private void market(String source) {
        Map<String, Object> row = new HashMap<>();
        row.put("contact_email", "dono@mercado.com");
        row.put("contact_phone", "42999990000");
        row.put("signup_ad_source", source);
        when(jdbc.queryForList(anyString(), anyMap())).thenReturn(source == null ? List.of() : List.of(row));
    }

    @Test
    void primeiroPagamentoLevaSoOsCamposCombinados() {
        market(SalesPanelService.adSourceJson("fb.1.1767000000000.AbC-1_x", "lancamento"));
        assertThat(service("chave").send("compra", market, 19700)).isTrue();

        JsonNode b = received.get(0);
        List<String> fields = new ArrayList<>();
        b.fieldNames().forEachRemaining(fields::add);
        assertThat(fields).containsExactlyInAnyOrder("origem", "evento", "event_id", "cliente_id", "email", "telefone",
            "valor", "moeda", "url", "fbc", "campanha");
        assertThat(b.get("event_id").asText()).isEqualTo("mercadoflow-compra-" + market);
        assertThat(b.get("valor").decimalValue()).isEqualByComparingTo("197.00");
        assertThat(b.get("fbc").asText()).isEqualTo("fb.1.1767000000000.AbC-1_x");
        assertThat(auth).containsExactly("Bearer chave");
    }

    @Test
    void cadastroSemAnuncioVaiSemOrigemESemValor() {
        market("{}");
        assertThat(service("chave").send("cadastro", market, null)).isTrue();
        assertThat(received.get(0).has("fbc")).isFalse();
        assertThat(received.get(0).has("campanha")).isFalse();
        assertThat(received.get(0).has("valor")).isFalse();
    }

    @Test
    void contaQueNaoVeioDoSiteNuncaSai() {
        market(null);
        assertThat(service("chave").send("compra", market, 19700)).isFalse();
        assertThat(received).isEmpty();
    }

    @Test
    void semChaveFicaDesligado() {
        SalesPanelService s = service("");
        s.signup(market);
        s.subscriptionPaid(market, 19700);
        verifyNoInteractions(jdbc);
        assertThat(received).isEmpty();
    }

    @Test
    void repeteEmFalhaDoServidorEParaQuandoODadoFoiRecusado() {
        market("{}");
        answers.addAll(List.of(500, 503, 200));
        assertThat(service("chave").send("cadastro", market, null)).isTrue();
        assertThat(received).hasSize(3);

        received.clear();
        answers.add(401);
        assertThat(service("chave").send("cadastro", market, null)).isFalse();
        assertThat(received).hasSize(1);
    }

    @Test
    void origemEstranhaEDescartadaECampanhaEncurtada() {
        assertThat(SalesPanelService.adSourceJson(null, null)).isEqualTo("{}");
        assertThat(SalesPanelService.adSourceJson("<script>", " ")).isEqualTo("{}");
        assertThat(SalesPanelService.adSourceJson("fb.1.1." + "a".repeat(400), "x".repeat(80)))
            .isEqualTo("{\"campaign\":\"" + "x".repeat(60) + "\"}");
    }
}
