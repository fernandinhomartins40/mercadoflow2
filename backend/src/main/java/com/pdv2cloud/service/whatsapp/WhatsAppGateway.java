package com.pdv2cloud.service.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Conversa com o serviço mercadoflow-whatsapp (pasta whatsapp/), que mantém o
 * WhatsApp de cada loja conectado. Só pela rede interna do Docker.
 */
@Component
public class WhatsAppGateway {

    /** Aviso do serviço com mais de 5 minutos não vale (cada tentativa é assinada de novo). */
    static final long MAX_AGE_MS = 300_000;

    private final String baseUrl;
    private final String token;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
        .version(HttpClient.Version.HTTP_1_1)
        .connectTimeout(Duration.ofSeconds(3))
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    public WhatsAppGateway(@Value("${app.whatsapp.service-url:}") String baseUrl,
                           @Value("${app.whatsapp.service-token:}") String token) {
        this.baseUrl = baseUrl == null ? "" : baseUrl.replaceAll("/+$", "");
        this.token = token == null ? "" : token.trim();
    }

    /** Situação ao vivo. {@code reachable} falso = o serviço não respondeu. */
    public record Live(boolean reachable, String state, String qr, String me, String name, String reason,
                       int sentToday, int dailyLimit, Long pausedUntil, Long pausedNewUntil) {
        static Live off() {
            return new Live(false, "desligado", null, null, null, null, 0, 0, null, null);
        }

        public boolean ready() {
            return "conectado".equals(state);
        }
    }

    /**
     * Resultado do envio. {@code retry}: não saiu e pode tentar de novo com a
     * mesma chave. {@code uncertain}: pode ter saído; nunca reenviar sozinho.
     */
    public record Result(boolean ok, String wamid, String code, String message, boolean retry) {
        public boolean uncertain() {
            return "incerto".equals(code);
        }
    }

    public boolean enabled() {
        return token.length() >= 32 && !baseUrl.isEmpty();
    }

    public Live status(UUID marketId) {
        return live(call("GET", marketId, "", null, 8));
    }

    /** Liga a conexão. Devolve a mensagem de erro do serviço em {@code reason} quando ele recusa. */
    public Live connect(UUID marketId) {
        JsonNode n = call("POST", marketId, "/connect", Map.of(), 20);
        if (n != null && !n.path("ok").asBoolean()) {
            return new Live(true, "erro", null, null, null, n.path("message").asText("Não foi possível conectar"), 0, 0, null, null);
        }
        return live(n);
    }

    public Live disconnect(UUID marketId) {
        return live(call("POST", marketId, "/disconnect", Map.of(), 40));
    }

    /**
     * Envia uma mensagem. A mesma chave nunca sai duas vezes, então repetir a
     * chamada depois de uma falha de rede é seguro.
     *
     * @param listen o destinatário pode responder ao MercadoFlow (dono da loja)
     * @param reply  resposta a uma mensagem que acabou de chegar
     */
    public Result send(UUID marketId, String key, String phone, String text, boolean listen, boolean reply) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("key", key);
        body.put("to", phone);
        body.put("text", text.length() > 4000 ? text.substring(0, 3999) + "…" : text);
        body.put("listen", listen);
        body.put("reply", reply);
        JsonNode n = call("POST", marketId, "/send", body, 180);
        if (n == null) {
            return new Result(false, null, "sem_servico", "O serviço de WhatsApp não respondeu", true);
        }
        if (n.path("ok").asBoolean()) {
            return new Result(true, n.path("wamid").asText(null), null, null, false);
        }
        return new Result(false, null, n.path("code").asText("erro"), n.path("message").asText("Falha no envio"), n.path("retry").asBoolean());
    }

    /** Confere a assinatura e a hora do aviso que o serviço mandou. */
    public boolean validSignature(byte[] body, String timestamp, String signature, long nowMs) {
        if (!enabled() || timestamp == null || signature == null || !timestamp.matches("\\d{1,15}")
            || Math.abs(nowMs - Long.parseLong(timestamp)) > MAX_AGE_MS) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(token.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
            return MessageDigest.isEqual(mac.doFinal(body), HexFormat.of().parseHex(signature));
        } catch (Exception e) {
            return false;
        }
    }

    private JsonNode call(String method, UUID marketId, String path, Object body, int seconds) {
        if (!enabled()) {
            return null;
        }
        try {
            HttpRequest.BodyPublisher payload = body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body), StandardCharsets.UTF_8);
            HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(baseUrl + "/sessions/" + marketId + path))
                .timeout(Duration.ofSeconds(seconds))
                .header("Authorization", "Bearer " + token)
                .header("Content-Type", "application/json")
                .method(method, payload).build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            return res.statusCode() == 200 ? mapper.readTree(res.body()) : null;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static Live live(JsonNode n) {
        if (n == null) {
            return Live.off();
        }
        return new Live(true, n.path("state").asText("desligado"), n.path("qr").asText(null), n.path("me").asText(null),
            n.path("name").asText(null), n.path("reason").asText(null), n.path("sentToday").asInt(), n.path("dailyLimit").asInt(),
            n.path("pausedUntil").isNumber() ? n.path("pausedUntil").asLong() : null,
            n.path("pausedNewUntil").isNumber() ? n.path("pausedNewUntil").asLong() : null);
    }
}
