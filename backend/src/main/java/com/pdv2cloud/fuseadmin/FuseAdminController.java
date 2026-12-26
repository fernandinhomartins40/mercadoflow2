package com.pdv2cloud.fuseadmin;

import com.pdv2cloud.model.dto.SuperAdminUserStatusRequest;
import com.pdv2cloud.model.entity.PlanType;
import com.pdv2cloud.service.SubscriptionAdminService;
import com.pdv2cloud.service.SuperAdminService;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Rotas comuns do contrato Fuse Admin v1 (as mesmas em todos os produtos da casa).
 * Chegam aqui pelo {@link FuseAdminFilter}, já com o superadmin autenticado.
 */
@Profile("!jobs")
@RestController
@RequestMapping("/api/v1/super-admin/fuse-v1")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class FuseAdminController {

    private static final String USUARIOS = "from users u left join markets m on m.id = u.market_id "
        + "where u.role <> 'SUPER_ADMIN' ";
    private static final String PRECO = "case when c.monthly_price_cents >= 0 then c.monthly_price_cents else coalesce(m.custom_price_cents, 0) end";

    private final NamedParameterJdbcTemplate jdbc;
    private final SuperAdminService admin;
    private final SubscriptionAdminService assinaturas;

    public FuseAdminController(NamedParameterJdbcTemplate jdbc, SuperAdminService admin, SubscriptionAdminService assinaturas) {
        this.jdbc = jdbc;
        this.admin = admin;
        this.assinaturas = assinaturas;
    }

    @GetMapping("/capabilities")
    public Map<String, Object> capabilities() {
        return Map.of("version", "1", "app", "mercadoflow",
            "features", List.of("health", "metrics", "users", "actions", "billing", "super_admin"));
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        boolean banco;
        try {
            banco = Integer.valueOf(1).equals(jdbc.queryForObject("select 1", Map.of(), Integer.class));
        } catch (RuntimeException e) {
            banco = false;
        }
        return Map.of("ok", banco, "version", "1.0.0", "checks", Map.of("db", banco ? "ok" : "fail"));
    }

    @GetMapping("/metrics/summary")
    public Map<String, Object> metrics(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        LocalDateTime ate = instante(to, Instant.now());
        LocalDateTime de = instante(from, Instant.now().minus(30, ChronoUnit.DAYS));
        Map<String, Object> p = Map.of("de", Timestamp.valueOf(de), "ate", Timestamp.valueOf(ate));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("signups", numero("select count(*) from users where role <> 'SUPER_ADMIN' and created_at between :de and :ate", p));
        out.put("active_daily", numero("select count(*) from users where role <> 'SUPER_ADMIN' and last_login_at > now() - interval '1 day'", p));
        out.put("active_monthly", numero("select count(*) from users where role <> 'SUPER_ADMIN' and last_login_at > now() - interval '30 days'", p));
        out.put("paying", numero("select count(*) from subscriptions where status in ('ACTIVE', 'PAST_DUE', 'RESTRICTED')", p));
        // Mesmas fontes de "recebido" da tela de receita (BillingInsightsService.revenue).
        out.put("revenue_cents",
            numero("select coalesce(sum(value_cents), 0) from billing_payments where kind = 'SUBSCRIPTION' and paid_at between :de and :ate", p)
            + numero("select coalesce(sum(amount_cents), 0) from ai_orders where status = 'PAID' and paid_at between :de and :ate", p)
            + numero("select coalesce(sum(amount_cents), 0) from confere_orders where status = 'PAID' and paid_at between :de and :ate", p));
        out.put("currency", "BRL");
        return out;
    }

    @GetMapping("/users")
    public Map<String, Object> users(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String status,
                                     @RequestParam(defaultValue = "1") int page, @RequestParam(name = "per_page", defaultValue = "50") int perPage) {
        int pagina = Math.max(1, page);
        int porPagina = Math.min(200, Math.max(1, perPage));
        String filtro = switch (status) {
            case "active" -> "and u.is_active ";
            case "blocked" -> "and not coalesce(u.is_active, false) ";
            case "pending" -> "and false ";
            default -> "";
        };
        MapSqlParameterSource p = new MapSqlParameterSource().addValue("limite", porPagina).addValue("pula", (long) (pagina - 1) * porPagina);
        if (!q.isBlank()) {
            filtro += "and (lower(u.name) like :q or lower(u.email) like :q or lower(m.name) like :q) ";
            p.addValue("q", "%" + q.trim().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("total", jdbc.queryForObject("select count(*) " + USUARIOS + filtro, p, Long.class));
        out.put("page", pagina);
        out.put("users", jdbc.queryForList("select u.id, u.name, u.email, m.contact_phone, m.plan_type, u.is_active, u.created_at "
            + USUARIOS + filtro + "order by u.created_at desc nulls last, u.id limit :limite offset :pula", p).stream().map(this::usuario).toList());
        return out;
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<Map<String, Object>> user(@PathVariable UUID id) {
        Map<String, Object> linha = linha(id);
        if (linha == null) {
            return ResponseEntity.status(404).body(Map.of("error", "usuário não encontrado"));
        }
        Map<String, Object> extra = new LinkedHashMap<>();
        extra.put("papel", linha.get("role"));
        extra.put("mercado", linha.get("market_name"));
        extra.put("cobranca", linha.get("billing_status"));
        extra.put("ultimo_acesso", iso(linha.get("last_login_at")));
        return ResponseEntity.ok(Map.of("user", usuario(linha), "extra", extra));
    }

    @PostMapping("/users/{id}/actions")
    public ResponseEntity<Map<String, Object>> action(@PathVariable UUID id, @RequestBody Map<String, Object> body, Authentication auth) {
        Map<String, Object> linha = linha(id);
        if (linha == null) {
            return ResponseEntity.status(404).body(Map.of("error", "usuário não encontrado"));
        }
        String motivo = texto(body.get("reason"));
        if (motivo.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "informe o motivo"));
        }
        switch (texto(body.get("action"))) {
            case "block", "unblock" -> {
                SuperAdminUserStatusRequest pedido = new SuperAdminUserStatusRequest();
                pedido.setActive("unblock".equals(texto(body.get("action"))));
                admin.updateUserStatus(id, pedido);
            }
            case "set_plan" -> {
                String plano = texto(body.get("plan")).toUpperCase(Locale.ROOT);
                if (Arrays.stream(PlanType.values()).noneMatch(x -> x.name().equals(plano))) {
                    return ResponseEntity.badRequest().body(Map.of("error", "plano inválido"));
                }
                if (linha.get("root_id") == null) {
                    return ResponseEntity.badRequest().body(Map.of("error", "este usuário não tem mercado"));
                }
                assinaturas.changePlan((UUID) linha.get("root_id"), PlanType.valueOf(plano), motivo + " (Fuse Control)", auth.getName());
            }
            default -> {
                return ResponseEntity.badRequest().body(Map.of("error", "ação não suportada"));
            }
        }
        return ResponseEntity.ok(Map.of("ok", true, "user", usuario(linha(id))));
    }

    /** Uma linha por cliente (matriz); quem nunca pagou nem testou fica de fora. */
    @GetMapping("/billing/subscriptions")
    public Map<String, Object> subscriptions(@RequestParam(defaultValue = "") String status) {
        List<Map<String, Object>> linhas = jdbc.queryForList("select s.market_id, s.plan_code, s.status, s.current_period_end, s.trial_ends_at, "
            + "coalesce(m.owner_id, (select u.id from users u where u.market_id = m.id order by u.created_at limit 1)) as user_id, "
            + PRECO + " + coalesce((select sum(sa.quantity * ad.monthly_price_cents) from subscription_addons sa "
            + "join addon_catalog ad on ad.code = sa.addon_code where sa.market_id = s.market_id), 0) as cents "
            + "from subscriptions s join markets m on m.id = s.market_id left join plan_catalog c on c.code = s.plan_code "
            + "where s.status <> 'FREE' order by s.updated_at desc", Map.of());
        List<Map<String, Object>> lista = linhas.stream().map(l -> {
            String estado = switch (String.valueOf(l.get("status"))) {
                case "ACTIVE" -> "active";
                case "TRIAL" -> "trialing";
                case "PAST_DUE", "RESTRICTED" -> "past_due";
                default -> "canceled";
            };
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("user_id", String.valueOf(l.get("user_id") == null ? l.get("market_id") : l.get("user_id")));
            s.put("plan", l.get("plan_code"));
            s.put("status", estado);
            s.put("amount_cents", l.get("cents") == null ? 0L : ((Number) l.get("cents")).longValue());
            s.put("currency", "BRL");
            s.put("interval", "month");
            s.put("current_period_end", iso("trialing".equals(estado) ? l.get("trial_ends_at") : l.get("current_period_end")));
            return s;
        }).filter(s -> status.isBlank() || status.equals(s.get("status"))).toList();
        return Map.of("subscriptions", lista);
    }

    private Map<String, Object> linha(UUID id) {
        return jdbc.queryForList("select u.id, u.name, u.email, u.role, u.is_active, u.created_at, u.last_login_at, m.contact_phone, m.plan_type, "
            + "m.name as market_name, m.billing_status, coalesce(m.parent_market_id, m.id) as root_id " + USUARIOS + "and u.id = :id",
            Map.of("id", id)).stream().findFirst().orElse(null);
    }

    private Map<String, Object> usuario(Map<String, Object> l) {
        Map<String, Object> u = new LinkedHashMap<>();
        u.put("id", String.valueOf(l.get("id")));
        u.put("name", l.get("name"));
        u.put("email", l.get("email"));
        u.put("phone", l.get("contact_phone"));
        u.put("plan", l.get("plan_type"));
        u.put("status", Boolean.TRUE.equals(l.get("is_active")) ? "active" : "blocked");
        u.put("created_at", iso(l.get("created_at")));
        return u;
    }

    private long numero(String sql, Map<String, Object> p) {
        Long n = jdbc.queryForObject(sql, p, Long.class);
        return n == null ? 0 : n;
    }

    private static String texto(Object v) {
        return v == null ? "" : String.valueOf(v).trim();
    }

    /** O banco guarda o horário local do servidor, sem fuso. */
    private static String iso(Object v) {
        return v instanceof Timestamp t ? t.toLocalDateTime().atZone(ZoneId.systemDefault()).toInstant().toString() : null;
    }

    private static LocalDateTime instante(String v, Instant padrao) {
        Instant i = padrao;
        if (v != null && !v.isBlank()) {
            try {
                i = Instant.parse(v);
            } catch (DateTimeParseException e) {
                throw new IllegalArgumentException("data inválida");
            }
        }
        return LocalDateTime.ofInstant(i, ZoneId.systemDefault());
    }
}
