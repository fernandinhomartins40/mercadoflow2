package com.pdv2cloud.service.billing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pdv2cloud.tenancy.TenantContext;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Avisa o painel de campanhas da Fuse Agência sobre o cadastro e o primeiro
 * pagamento de quem criou a conta pelo SITE; o painel repassa à Meta com e-mail,
 * telefone e código da conta embaralhados (hash). Política de privacidade,
 * "Com quem compartilhamos".
 *
 * Só sai conta com signup_ad_source preenchido (formulário do site). Nunca sai
 * venda, produto, nota, CPF, CNPJ ou dado de cliente do mercado.
 *
 * Melhor esforço: roda fora da requisição e da transação, e uma falha só vai
 * para o log. Sem chave, fica desligado.
 */
@Service
public class SalesPanelService {

    private static final Logger log = LoggerFactory.getLogger(SalesPanelService.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final int TRIES = 3;

    private final NamedParameterJdbcTemplate jdbc;
    private final String url;
    private final String key;
    private final String siteUrl;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ExecutorService queue = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "sales-panel");
        t.setDaemon(true);
        return t;
    });
    long pauseMs = 5000;

    public SalesPanelService(NamedParameterJdbcTemplate jdbc,
                             @Value("${app.sales-panel.url:}") String url,
                             @Value("${app.sales-panel.key:}") String key,
                             @Value("${app.public-base-url:https://mercadoflow.com}") String siteUrl) {
        this.jdbc = jdbc;
        this.url = url;
        this.key = key == null ? "" : key.trim();
        this.siteUrl = siteUrl;
    }

    /** Origem recebida do formulário do site, pronta para gravar; nulo = não veio do site. */
    public static String adSourceJson(String fbc, String campaign) {
        Map<String, String> m = new LinkedHashMap<>();
        if (fbc != null && fbc.length() <= 300 && fbc.matches("fb\\.1\\.\\d{1,16}\\.[\\w.-]+")) {
            m.put("fbc", fbc);
        }
        if (campaign != null && !campaign.isBlank()) {
            String c = campaign.replaceAll("\\p{Cntrl}", "").trim();
            m.put("campaign", c.length() > 60 ? c.substring(0, 60) : c);
        }
        return JSON.valueToTree(m).toString();
    }

    public void signup(UUID marketId) {
        later("cadastro", marketId, null);
    }

    /** Todo pagamento de assinatura passa aqui; o painel só conta o primeiro de cada conta (event_id). */
    public void subscriptionPaid(UUID marketId, int cents) {
        if (cents > 0) {
            later("compra", marketId, cents);
        }
    }

    private void later(String event, UUID marketId, Integer cents) {
        if (key.isEmpty() || url == null || url.isBlank() || marketId == null) {
            return;
        }
        Runnable work = () -> queue.execute(() -> {
            try {
                send(event, marketId, cents);
            } catch (RuntimeException e) {
                log.warn("Painel de vendas: {} do mercado {} não enviado ({})", event, marketId, e.getClass().getSimpleName());
            }
        });
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    work.run();
                }
            });
        } else {
            work.run();
        }
    }

    boolean send(String event, UUID marketId, Integer cents) {
        List<Map<String, Object>> rows = TenantContext.runAsSystem(() -> jdbc.queryForList(
            "select contact_email, contact_phone, signup_ad_source from markets "
                + "where id = :m and signup_ad_source is not null", Map.of("m", marketId)));
        if (rows.isEmpty()) {
            return false;
        }
        Map<String, Object> m = rows.get(0);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("origem", "mercadoflow");
        body.put("evento", event);
        body.put("event_id", "mercadoflow-" + event + "-" + marketId);
        body.put("cliente_id", marketId.toString());
        put(body, "email", (String) m.get("contact_email"));
        put(body, "telefone", (String) m.get("contact_phone"));
        if (cents != null) {
            body.put("valor", BigDecimal.valueOf(cents, 2));
        }
        body.put("moeda", "BRL");
        body.put("url", siteUrl + "/register");
        try {
            JsonNode src = JSON.readTree((String) m.get("signup_ad_source"));
            put(body, "fbc", src.path("fbc").asText(null));
            put(body, "campanha", src.path("campaign").asText(null));
            return post(event, marketId, JSON.writeValueAsString(body));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            log.warn("Painel de vendas: origem ilegível no mercado {}", marketId);
            return false;
        }
    }

    private boolean post(String event, UUID marketId, String body) {
        String error = "";
        for (int i = 0; i < TRIES; i++) {
            try {
                if (i > 0) {
                    Thread.sleep(pauseMs * i);
                }
                HttpResponse<Void> r = http.send(HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .header("Authorization", "Bearer " + key)
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.discarding());
                if (r.statusCode() / 100 == 2) {
                    return true;
                }
                error = "HTTP " + r.statusCode();
                if (r.statusCode() < 500) {
                    break; // dado ou chave errados: repetir não resolve
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            } catch (java.io.IOException e) {
                error = e.getClass().getSimpleName();
            }
        }
        log.warn("Painel de vendas: {} do mercado {} não entregue ({})", event, marketId, error);
        return false;
    }

    private static void put(Map<String, Object> body, String field, String value) {
        if (value != null && !value.isBlank()) {
            body.put(field, value);
        }
    }
}
