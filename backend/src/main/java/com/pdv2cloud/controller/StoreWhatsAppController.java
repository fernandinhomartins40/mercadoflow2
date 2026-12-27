package com.pdv2cloud.controller;

import com.pdv2cloud.service.MarketAccessService;
import com.pdv2cloud.service.whatsapp.StoreWhatsAppService;
import com.pdv2cloud.service.whatsapp.SupplierOrderWhatsApp;
import com.pdv2cloud.service.whatsapp.WhatsAppOutbox;
import jakarta.servlet.http.HttpServletRequest;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** WhatsApp da loja por QR Code: conectar, desconectar e mandar o pedido ao fornecedor. */
@Profile("!jobs")
@RestController
@RequestMapping("/api/v1/markets/{marketId}")
public class StoreWhatsAppController {

    private final MarketAccessService access;
    private final StoreWhatsAppService store;
    private final SupplierOrderWhatsApp orders;
    private final WhatsAppOutbox outbox;

    public StoreWhatsAppController(MarketAccessService access, StoreWhatsAppService store, SupplierOrderWhatsApp orders, WhatsAppOutbox outbox) {
        this.access = access;
        this.store = store;
        this.orders = orders;
        this.outbox = outbox;
    }

    // Só o dono vê: durante a conexão, a resposta traz o QR Code, que dá acesso ao WhatsApp da loja.
    @GetMapping("/whatsapp")
    @PreAuthorize("hasRole('MARKET_OWNER')")
    public StoreWhatsAppService.View view(@PathVariable UUID marketId, Authentication auth) {
        access.assertCanAccessMarket(marketId, auth);
        return store.view(marketId);
    }

    @PostMapping("/whatsapp/connect")
    @PreAuthorize("hasRole('MARKET_OWNER')")
    public StoreWhatsAppService.View connect(@PathVariable UUID marketId, @RequestBody Map<String, String> body, Authentication auth,
                                             HttpServletRequest request) {
        access.assertCanAccessMarket(marketId, auth);
        String realIp = request.getHeader("X-Real-IP");
        return store.connect(marketId, body.get("riskVersion"), auth.getName(),
            realIp != null && !realIp.isBlank() ? realIp.trim() : request.getRemoteAddr());
    }

    @PostMapping("/whatsapp/disconnect")
    @PreAuthorize("hasRole('MARKET_OWNER')")
    public StoreWhatsAppService.View disconnect(@PathVariable UUID marketId, Authentication auth) {
        access.assertCanAccessMarket(marketId, auth);
        return store.disconnect(marketId);
    }

    /** Dá para mandar este pedido pelo WhatsApp da loja? E o último envio, como ficou? */
    @GetMapping("/supplier-orders/{orderId}/whatsapp")
    public Map<String, Object> delivery(@PathVariable UUID marketId, @PathVariable UUID orderId, Authentication auth) {
        access.assertCanAccessMarket(marketId, auth);
        Map<String, Object> out = new HashMap<>();
        out.put("connected", store.connected(marketId));
        out.put("delivery", outbox.last(marketId, SupplierOrderWhatsApp.KIND, orderId));
        return out;
    }

    @PostMapping("/supplier-orders/{orderId}/whatsapp")
    public SupplierOrderWhatsApp.Sent send(@PathVariable UUID marketId, @PathVariable UUID orderId,
                                           @RequestBody(required = false) Map<String, String> body, Authentication auth) {
        access.assertCanAccessMarket(marketId, auth);
        return orders.send(marketId, orderId, body == null ? null : body.get("phone"), auth.getName());
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> conflict(IllegalStateException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", e.getMessage()));
    }
}
