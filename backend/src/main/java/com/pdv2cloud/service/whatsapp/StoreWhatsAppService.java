package com.pdv2cloud.service.whatsapp;

import com.pdv2cloud.service.AuditService;
import com.pdv2cloud.service.billing.NotificationService;
import com.pdv2cloud.service.confere.PixCode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Lazy;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * WhatsApp da própria loja, conectado por QR Code. A situação fica gravada
 * para o resto do sistema saber se dá para enviar; a tela consulta o serviço
 * ao vivo e corrige o que estiver gravado errado.
 */
@Service
public class StoreWhatsAppService {

    /** Versão do aviso de risco mostrado na tela. Mudou o texto? Suba aqui e em StoreWhatsApp.tsx. */
    public static final String RISK_VERSION = "2026-12-27";
    private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");

    private final NamedParameterJdbcTemplate jdbc;
    private final WhatsAppGateway gateway;
    private final NotificationService notifications;
    private final AuditService audit;

    public StoreWhatsAppService(NamedParameterJdbcTemplate jdbc, WhatsAppGateway gateway, @Lazy NotificationService notifications,
                                AuditService audit) {
        this.jdbc = jdbc;
        this.gateway = gateway;
        this.notifications = notifications;
        this.audit = audit;
    }

    /**
     * O que a tela mostra. {@code state}: indisponivel, desligado, iniciando,
     * qr, lido, conectado, caiu ou erro.
     */
    public record View(boolean available, String state, String qrPng, String phone, String name, LocalDateTime connectedAt,
                       String reason, int sentToday, int dailyLimit, LocalDateTime pausedUntil, LocalDateTime newContactsPausedUntil,
                       String riskVersion) {}

    private record Row(String status, String phone, String name, LocalDateTime connectedAt, String reason) {}

    private Row row(UUID marketId) {
        List<Row> r = jdbc.query("select status, phone, display_name, connected_at, reason from whatsapp_connections where market_id = :m",
            Map.of("m", marketId), (rs, i) -> new Row(rs.getString("status"), rs.getString("phone"), rs.getString("display_name"),
                rs.getTimestamp("connected_at") == null ? null : rs.getTimestamp("connected_at").toLocalDateTime(), rs.getString("reason")));
        return r.isEmpty() ? new Row("DESLIGADO", null, null, null, null) : r.get(0);
    }

    /** A loja tem um WhatsApp conectado? (situação gravada; não consulta o serviço) */
    public boolean connected(UUID marketId) {
        return gateway.enabled() && "CONECTADO".equals(row(marketId).status());
    }

    public View view(UUID marketId) {
        if (!gateway.enabled()) {
            return new View(false, "indisponivel", null, null, null, null, null, 0, 0, null, null, RISK_VERSION);
        }
        return view(marketId, gateway.status(marketId));
    }

    private View view(UUID marketId, WhatsAppGateway.Live live) {
        Row row = row(marketId);
        if (!live.reachable()) {
            return new View(false, "indisponivel", null, row.phone(), row.name(), row.connectedAt(), row.reason(), 0, 0, null, null, RISK_VERSION);
        }
        // Um aviso perdido (backend reiniciando) não pode deixar a situação gravada errada.
        if (live.ready() && !"CONECTADO".equals(row.status())) {
            markConnected(marketId, live.me(), live.name());
            row = row(marketId);
        } else if ("CONECTADO".equals(row.status()) && ("desligado".equals(live.state()) || "qr".equals(live.state()))) {
            markDisconnected(marketId, live.reason());
            row = row(marketId);
        }
        String reason = live.reason() != null ? live.reason() : "desligado".equals(live.state()) ? row.reason() : null;
        return new View(true, live.state(), live.qr() == null ? null : PixCode.qrPngBase64(live.qr()), row.phone(), row.name(),
            row.connectedAt(), reason, live.sentToday(), live.dailyLimit(), local(live.pausedUntil()), local(live.pausedNewUntil()), RISK_VERSION);
    }

    /** Começa a conexão. O dono precisa ter lido e aceitado o aviso de risco na versão atual. */
    public View connect(UUID marketId, String acceptedVersion, String actor, String ip) {
        if (!gateway.enabled()) {
            throw new IllegalStateException("O WhatsApp por QR Code ainda não está ligado neste servidor.");
        }
        if (!RISK_VERSION.equals(acceptedVersion)) {
            throw new IllegalArgumentException("Leia o aviso e marque que está de acordo antes de conectar.");
        }
        jdbc.update("insert into whatsapp_connections (market_id, status, accepted_at, accepted_by, accepted_ip, accepted_version) "
                + "values (:m, 'CONECTANDO', now(), :u, :ip, :v) on conflict (market_id) do update set "
                + "status = case when whatsapp_connections.status = 'CONECTADO' then 'CONECTADO' else 'CONECTANDO' end, reason = null, "
                + "accepted_at = now(), accepted_by = :u, accepted_ip = :ip, accepted_version = :v, updated_at = now()",
            new MapSqlParameterSource().addValue("m", marketId).addValue("u", actor).addValue("ip", ip).addValue("v", RISK_VERSION));
        audit.logAction("MARKET", marketId, "WHATSAPP_CONNECT_STARTED", true, Map.of("textVersion", RISK_VERSION));
        WhatsAppGateway.Live live = gateway.connect(marketId);
        if (!live.reachable()) {
            throw new IllegalStateException("O serviço de WhatsApp não respondeu. Tente de novo em um minuto.");
        }
        return view(marketId, live);
    }

    /** Desconecta o aparelho e apaga a sessão. Só dá por desconectado quando o serviço confirma. */
    public View disconnect(UUID marketId) {
        WhatsAppGateway.Live live = gateway.disconnect(marketId);
        if (!live.reachable()) {
            throw new IllegalStateException("O serviço de WhatsApp não respondeu. Tente de novo ou desconecte pelo celular, em Aparelhos conectados.");
        }
        markDisconnected(marketId, "desconectado_no_painel");
        audit.logAction("MARKET", marketId, "WHATSAPP_DISCONNECTED", true, Map.of());
        return view(marketId, live);
    }

    // ── Avisos do serviço ────────────────────────────────────────────────

    public void markConnected(UUID marketId, String phone, String name) {
        jdbc.update("insert into whatsapp_connections (market_id, status, phone, display_name, connected_at) values (:m, 'CONECTADO', :p, :n, now()) "
                + "on conflict (market_id) do update set status = 'CONECTADO', phone = :p, display_name = :n, connected_at = now(), "
                + "disconnected_at = null, reason = null, updated_at = now()",
            new MapSqlParameterSource().addValue("m", marketId).addValue("p", cut(phone, 20)).addValue("n", cut(name, 120)));
    }

    public void markDisconnected(UUID marketId, String reason) {
        jdbc.update("update whatsapp_connections set status = 'DESLIGADO', phone = null, display_name = null, disconnected_at = now(), "
                + "reason = :r, updated_at = now() where market_id = :m",
            new MapSqlParameterSource().addValue("m", marketId).addValue("r", cut(reason, 60)));
    }

    /** Desconectou sem ninguém pedir pelo painel: o dono precisa saber, porque os pedidos param de sair. */
    public void lost(UUID marketId, String reason) {
        markDisconnected(marketId, reason);
        notifications.notify(marketId, "WHATSAPP_OFF", "whatsapp-off:" + LocalDate.now(ZONE), NotificationService.Severity.WARNING,
            "O WhatsApp da loja desconectou",
            "Os pedidos e avisos não saem pelo WhatsApp até você conectar de novo. Leva um minuto: abra a tela e leia o QR Code.",
            "Conectar de novo", "/app/decidir?aba=como", true);
    }

    public void blocked(UUID marketId) {
        notifications.notify(marketId, "WHATSAPP_BLOCKED", "whatsapp-blocked:" + LocalDate.now(ZONE), NotificationService.Severity.DANGER,
            "O WhatsApp restringiu o número da loja",
            "Paramos todos os envios por 24 horas para proteger o número. Enquanto isso, mande os pedidos pelo celular ou por e-mail.",
            null, null, true);
    }

    private static LocalDateTime local(Long epochMs) {
        return epochMs == null ? null : LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMs), ZONE);
    }

    private static String cut(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max);
    }
}
