package com.pdv2cloud.fuseadmin;

import com.pdv2cloud.security.CustomUserDetailsService;
import com.pdv2cloud.tenancy.TenantContext;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

/**
 * Em nome de quem o Fuse Control age: o superadmin principal (APP_SUPER_ADMIN_EMAIL)
 * ou, se ele estiver desativado, o superadmin ativo mais antigo. A conta de teste
 * nunca é escolhida.
 */
@Component
@Profile("!jobs")
public class FuseAdminActor {

    private final NamedParameterJdbcTemplate jdbc;
    private final CustomUserDetailsService usuarios;
    private final String principal;
    private final String teste;

    public FuseAdminActor(NamedParameterJdbcTemplate jdbc, CustomUserDetailsService usuarios,
                          @Value("${app.super-admin.email:superadmin@mercadoflow.com}") String principal,
                          @Value("${app.test-users.super-admin.email:superadmin.teste@mercadoflow.com}") String teste) {
        this.jdbc = jdbc;
        this.usuarios = usuarios;
        this.principal = principal == null ? "" : principal.trim();
        this.teste = teste == null ? "" : teste.trim();
    }

    /** Nulo quando não há superadmin ativo. */
    public UserDetails principal() {
        // Ainda não há tenant nesta altura do pedido; sem isto a RLS devolveria vazio.
        List<String> emails = TenantContext.runAsSystem(() -> jdbc.queryForList(
            "select email from users where role = 'SUPER_ADMIN' and is_active and lower(email) <> lower(:teste) "
                + "order by (lower(email) = lower(:principal)) desc, created_at limit 1",
            Map.of("teste", teste, "principal", principal), String.class));
        return emails.isEmpty() ? null : TenantContext.runAsSystem(() -> usuarios.loadUserByUsername(emails.get(0)));
    }
}
