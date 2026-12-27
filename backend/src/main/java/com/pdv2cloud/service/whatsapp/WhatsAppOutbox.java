package com.pdv2cloud.service.whatsapp;

import com.pdv2cloud.service.billing.NotificationService;
import com.pdv2cloud.tenancy.TenantContext;
import jakarta.annotation.PreDestroy;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Fila das mensagens que alguém da loja mandou enviar (pedido ao fornecedor,
 * diferença na entrega). A linha nasce na mesma transação da ação e só sai
 * depois do commit; "enviada" só quando o WhatsApp confirma.
 *
 * <p>Nunca sai duas vezes: a linha é reservada antes do envio e o serviço
 * reconhece a mesma chave (o id da linha).
 */
@Service
public class WhatsAppOutbox {

    private static final Logger log = LoggerFactory.getLogger(WhatsAppOutbox.class);
    /** Passou disso sem conseguir (loja desconectada, limite do dia): desiste e avisa. Pedido velho não sai de madrugada. */
    static final int EXPIRES_HOURS = 4;

    private final NamedParameterJdbcTemplate jdbc;
    private final WhatsAppGateway gateway;
    private final NotificationService notifications;
    private final ThreadPoolExecutor pool = new ThreadPoolExecutor(3, 3, 60, TimeUnit.SECONDS, new LinkedBlockingQueue<>(200), r -> {
        Thread t = new Thread(r, "whatsapp-outbox");
        t.setDaemon(true);
        return t;
    }, new ThreadPoolExecutor.DiscardPolicy()); // cheia: a varredura pega depois

    public WhatsAppOutbox(NamedParameterJdbcTemplate jdbc, WhatsAppGateway gateway, @Lazy NotificationService notifications) {
        this.jdbc = jdbc;
        this.gateway = gateway;
        this.notifications = notifications;
        pool.allowCoreThreadTimeOut(true);
    }

    @PreDestroy
    void shutdown() {
        pool.shutdown();
    }

    /** Situação de um envio para a tela. O telefone vai inteiro: é o contato da própria loja. */
    public record Delivery(UUID id, String status, String phone, String recipient, String error, LocalDateTime createdAt, LocalDateTime sentAt) {}

    /**
     * Coloca na fila. Se já existe um envio em andamento para o mesmo pedido,
     * devolve o que está lá em vez de criar outro.
     */
    public Delivery enqueue(UUID marketId, String kind, UUID refId, String phone, String recipient, String body, String actor) {
        List<UUID> created = jdbc.queryForList("insert into whatsapp_outbox (market_id, kind, ref_id, phone, recipient, body, created_by) "
                + "values (:m, :k, :r, :p, :n, :b, :u) on conflict do nothing returning id",
            new MapSqlParameterSource().addValue("m", marketId).addValue("k", kind).addValue("r", refId).addValue("p", phone)
                .addValue("n", recipient == null || recipient.length() <= 160 ? recipient : recipient.substring(0, 160))
                .addValue("b", body).addValue("u", actor), UUID.class);
        if (!created.isEmpty()) {
            UUID id = created.get(0);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        dispatchLater(id);
                    }
                });
            } else {
                dispatchLater(id);
            }
        }
        return last(marketId, kind, refId);
    }

    public Delivery last(UUID marketId, String kind, UUID refId) {
        List<Delivery> r = jdbc.query("select id, status, phone, recipient, error, created_at, sent_at from whatsapp_outbox "
                + "where market_id = :m and kind = :k and ref_id = :r order by created_at desc limit 1",
            Map.of("m", marketId, "k", kind, "r", refId), (rs, i) -> new Delivery((UUID) rs.getObject("id"), rs.getString("status"),
                rs.getString("phone"), rs.getString("recipient"), rs.getString("error"), rs.getTimestamp("created_at").toLocalDateTime(),
                rs.getTimestamp("sent_at") == null ? null : rs.getTimestamp("sent_at").toLocalDateTime()));
        return r.isEmpty() ? null : r.get(0);
    }

    void dispatchLater(UUID id) {
        pool.execute(() -> {
            try {
                TenantContext.runAsSystem(() -> dispatch(id));
            } catch (RuntimeException e) {
                log.warn("Envio {} pelo WhatsApp falhou: {}", id, e.getMessage());
            }
        });
    }

    /** O que ficou para trás: tentativas marcadas e envios interrompidos por reinício (a chave impede repetir). */
    public void sweep() {
        jdbc.update("update whatsapp_outbox set status = 'PENDENTE', updated_at = now() where status = 'ENVIANDO' "
            + "and updated_at < now() - interval '6 minutes'", Map.of());
        jdbc.queryForList("select id from whatsapp_outbox where status = 'PENDENTE' and next_attempt_at <= now() order by next_attempt_at limit 20",
            Map.of(), UUID.class).forEach(this::dispatchLater);
    }

    /** Envia uma linha. A chamada ao serviço fica fora de transação: pode levar mais de um minuto. */
    void dispatch(UUID id) {
        List<Map<String, Object>> claimed = jdbc.queryForList("update whatsapp_outbox set status = 'ENVIANDO', attempts = attempts + 1, "
            + "updated_at = now() where id = :id and status = 'PENDENTE' and next_attempt_at <= now() "
            + "returning market_id, phone, body, kind, recipient, attempts, created_at < now() - make_interval(hours => " + EXPIRES_HOURS + ") as expired",
            Map.of("id", id));
        if (claimed.isEmpty()) {
            return;
        }
        Map<String, Object> row = claimed.get(0);
        UUID marketId = (UUID) row.get("market_id");
        WhatsAppGateway.Result r = gateway.send(marketId, "saida:" + id, (String) row.get("phone"), (String) row.get("body"), false, false);
        if (r.ok()) {
            jdbc.update("update whatsapp_outbox set status = 'ENVIADA', wamid = :w, error = null, sent_at = now(), updated_at = now() where id = :id",
                new MapSqlParameterSource().addValue("id", id).addValue("w", r.wamid()));
            return;
        }
        if (r.retry() && !Boolean.TRUE.equals(row.get("expired"))) {
            int minutes = Math.min(30, 2 * ((Number) row.get("attempts")).intValue());
            jdbc.update("update whatsapp_outbox set status = 'PENDENTE', error = :e, next_attempt_at = now() + make_interval(mins => :n), "
                    + "updated_at = now() where id = :id",
                new MapSqlParameterSource().addValue("id", id).addValue("e", cut(r.message())).addValue("n", minutes));
            return;
        }
        jdbc.update("update whatsapp_outbox set status = :s, error = :e, updated_at = now() where id = :id",
            new MapSqlParameterSource().addValue("id", id).addValue("s", r.uncertain() ? "INCERTA" : "FALHOU").addValue("e", cut(r.message())));
        String who = row.get("recipient") == null ? "o fornecedor" : String.valueOf(row.get("recipient"));
        notifications.notify(marketId, "WHATSAPP_NOT_SENT", "whatsapp-not-sent:" + id, NotificationService.Severity.WARNING,
            r.uncertain() ? "Confira se a mensagem chegou" : "Uma mensagem não saiu pelo WhatsApp",
            ("PEDIDO".equals(row.get("kind")) ? "O pedido" : "O aviso") + " para " + who
                + (r.uncertain() ? " pode não ter chegado. Confira na conversa antes de mandar de novo." : " não foi enviado. " + r.message() + "."),
            "Abrir compras", "/app/lista-compras", false);
    }

    private static String cut(String s) {
        return s == null || s.length() <= 300 ? s : s.substring(0, 300);
    }
}
