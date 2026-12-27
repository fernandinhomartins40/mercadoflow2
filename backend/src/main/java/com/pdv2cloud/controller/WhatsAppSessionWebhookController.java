package com.pdv2cloud.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pdv2cloud.service.ai.agents.WhatsAppChannel;
import com.pdv2cloud.service.whatsapp.StoreWhatsAppService;
import com.pdv2cloud.service.whatsapp.WhatsAppGateway;
import com.pdv2cloud.tenancy.TenantContext;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Avisos do serviço mercadoflow-whatsapp: conectou, desconectou, número
 * restrito e resposta do dono. Sem JWT: vale a assinatura HMAC do corpo com
 * hora, feita com o token do serviço.
 */
@Profile("!jobs")
@RestController
@RequestMapping("/api/v1/public/whatsapp/session")
public class WhatsAppSessionWebhookController {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppSessionWebhookController.class);

    private final WhatsAppGateway gateway;
    private final StoreWhatsAppService store;
    private final WhatsAppChannel channel;
    private final ObjectMapper mapper = new ObjectMapper();

    public WhatsAppSessionWebhookController(WhatsAppGateway gateway, StoreWhatsAppService store, WhatsAppChannel channel) {
        this.gateway = gateway;
        this.store = store;
        this.channel = channel;
    }

    @PostMapping
    public ResponseEntity<Void> receive(@RequestBody byte[] raw,
                                        @RequestHeader(name = "X-MF-Timestamp", required = false) String timestamp,
                                        @RequestHeader(name = "X-MF-Signature", required = false) String signature) {
        if (raw.length > 16_000 || !gateway.validSignature(raw, timestamp, signature, System.currentTimeMillis())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        JsonNode e;
        UUID market;
        try {
            e = mapper.readTree(raw);
            market = UUID.fromString(e.path("market").asText());
        } catch (Exception ex) {
            return ResponseEntity.badRequest().build();
        }
        TenantContext.runAsSystem(() -> {
            switch (e.path("type").asText()) {
                case "conectado" -> store.markConnected(market, e.path("me").asText(null), e.path("name").asText(null));
                case "desconectado" -> store.lost(market, e.path("reason").asText(null));
                case "bloqueado" -> store.blocked(market);
                case "mensagem" -> channel.inboundFromStore(market, e.path("phone").asText(""), e.path("body").asText(""),
                    e.path("messageId").asText(""));
                default -> log.warn("Aviso desconhecido do serviço de WhatsApp: {}", e.path("type").asText());
            }
        });
        return ResponseEntity.ok().build();
    }
}
