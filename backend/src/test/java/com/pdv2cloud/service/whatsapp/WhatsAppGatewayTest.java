package com.pdv2cloud.service.whatsapp;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.pdv2cloud.model.dto.SupplierOrderDTO;
import com.pdv2cloud.model.dto.SupplierOrderItemDTO;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;

/** Conversa com o serviço de WhatsApp, telefone e texto do pedido. */
class WhatsAppGatewayTest {

    private static final String TOKEN = "t".repeat(40);

    private static String sign(String token, String ts, String body) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(token.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal((ts + "." + body).getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void assinaturaDoAvisoExigeTokenHoraECorpoCertos() throws Exception {
        WhatsAppGateway g = new WhatsAppGateway("http://x", TOKEN);
        long now = 1_800_000_000_000L;
        String ts = String.valueOf(now), body = "{\"type\":\"mensagem\",\"body\":\"sim, ação\"}";
        byte[] raw = body.getBytes(StandardCharsets.UTF_8);
        assertTrue(g.validSignature(raw, ts, sign(TOKEN, ts, body), now + 1_000));
        assertFalse(g.validSignature(raw, ts, sign("z".repeat(40), ts, body), now));
        assertFalse(g.validSignature((body + " ").getBytes(StandardCharsets.UTF_8), ts, sign(TOKEN, ts, body), now));
        assertFalse(g.validSignature(raw, ts, sign(TOKEN, ts, body), now + 600_000), "aviso velho não vale");
        assertFalse(g.validSignature(raw, ts, null, now));
        assertFalse(g.validSignature(raw, ts, "zz", now));
        assertFalse(new WhatsAppGateway("http://x", "").validSignature(raw, ts, sign(TOKEN, ts, body), now), "desligado não aceita nada");
    }

    @Test
    void enviaComOTokenEEntendeCadaResposta() throws Exception {
        AtomicReference<String> answer = new AtomicReference<>();
        AtomicReference<String> seen = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            seen.set(ex.getRequestHeaders().getFirst("Authorization") + " " + ex.getRequestURI() + " "
                + new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] out = answer.get().getBytes(StandardCharsets.UTF_8);
            ex.sendResponseHeaders(200, out.length);
            ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
        UUID market = UUID.randomUUID();
        WhatsAppGateway g = new WhatsAppGateway("http://127.0.0.1:" + server.getAddress().getPort(), TOKEN);
        try {
            answer.set("{\"ok\":true,\"wamid\":\"ABC\"}");
            WhatsAppGateway.Result ok = g.send(market, "saida:1", "5511987654321", "olá", false, false);
            assertTrue(ok.ok());
            assertEquals("ABC", ok.wamid());
            assertTrue(seen.get().startsWith("Bearer " + TOKEN + " /sessions/" + market + "/send "));
            assertTrue(seen.get().contains("\"key\":\"saida:1\"") && seen.get().contains("olá"));
            answer.set("{\"ok\":false,\"code\":\"desconectado\",\"message\":\"m\",\"retry\":true}");
            assertTrue(g.send(market, "saida:2", "5511987654321", "x", false, false).retry());
            answer.set("{\"ok\":false,\"code\":\"incerto\",\"message\":\"m\",\"retry\":false}");
            assertTrue(g.send(market, "saida:3", "5511987654321", "x", false, false).uncertain());
            answer.set("{\"state\":\"qr\",\"qr\":\"2@x\",\"pausedUntil\":null,\"dailyLimit\":40}");
            WhatsAppGateway.Live live = g.status(market);
            assertEquals("2@x", live.qr());
            assertNull(live.pausedUntil());
            assertFalse(live.ready());
        } finally {
            server.stop(0);
        }
        WhatsAppGateway.Result down = g.send(market, "saida:4", "5511987654321", "x", false, false);
        assertFalse(down.ok());
        assertTrue(down.retry(), "serviço fora do ar: tenta de novo com a mesma chave");
        assertFalse(g.status(market).reachable());
    }

    @Test
    void telefoneBrasileiro() {
        assertEquals("5511987654321", Phones.brazilian("(11) 98765-4321"));
        assertEquals("551133334444", Phones.brazilian("011 3333-4444"));
        assertEquals("5511987654321", Phones.brazilian("+55 11 98765-4321"));
        assertNull(Phones.brazilian("3333-4444"));
        assertNull(Phones.brazilian("+1 415 555 2671 00"));
        assertNull(Phones.brazilian(null));
    }

    private static SupplierOrderItemDTO item(String name, String qty, String unit, String pack) {
        return new SupplierOrderItemDTO(null, null, null, name, null, null, new BigDecimal(qty), null, unit,
            pack == null ? null : new BigDecimal(pack), new BigDecimal("19.90"), null, null, null, null, null);
    }

    @Test
    void textoDoPedidoSemPrecosEmOrdemAlfabetica() {
        SupplierOrderDTO o = new SupplierOrderDTO(null, null, "ATACADO SUL LTDA", " Atacado Sul ", null, "ENVIADO", null, "PED00007",
            LocalDateTime.of(2026, 12, 27, 9, 0), null, null, null, null, new BigDecimal("999"), "Entregar cedo", 3,
            List.of(item("Óleo de soja", "1200.000", "UN", null), item("Arroz 5kg", "10", "FD", "6"), item("Banana", "7.5", "KG", null)),
            false, false, true, true, null, null);
        assertEquals("""
            *Pedido PED00007*
            Loja: Mercado Bom
            Fornecedor: Atacado Sul
            Data: 27/12/2026

            • 10 fardo (6 un.) — Arroz 5kg
            • 7,5 kg — Banana
            • 1.200 un. — Óleo de soja

            3 itens
            Obs.: Entregar cedo""", SupplierOrderWhatsApp.text(o, "Mercado Bom"));
    }
}
