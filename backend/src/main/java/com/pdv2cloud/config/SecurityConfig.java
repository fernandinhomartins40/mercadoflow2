package com.pdv2cloud.config;

import java.util.List;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import com.pdv2cloud.security.AgentApiKeyAuthenticationFilter;
import com.pdv2cloud.security.JwtAuthenticationFilter;
import com.pdv2cloud.security.HmacSignatureFilter;
import com.pdv2cloud.security.RateLimitFilter;
import com.pdv2cloud.security.TenantAccessFilter;

@Configuration
@Profile("!jobs")
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthenticationFilter jwtAuthFilter;

    @Autowired
    private com.pdv2cloud.security.PartnerAuthenticationFilter partnerAuthFilter;

    @Autowired
    private com.pdv2cloud.security.CatalogServiceTokenFilter catalogServiceTokenFilter;

    @Autowired
    private AgentApiKeyAuthenticationFilter apiKeyAuthFilter;

    @Autowired
    private HmacSignatureFilter hmacSignatureFilter;

    @Autowired
    private RateLimitFilter rateLimitFilter;

    @Autowired
    private TenantAccessFilter tenantAccessFilter;

    @Value("${cors.allowed-origins}")
    private String allowedOrigins;

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.disable())
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/v1/auth/login", "/api/v1/auth/register",
                    "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password", "/api/v1/auth/confirm-email", "/api/v1/auth/login/2fa",
                    "/api/v1/auth/account-deletion/cancel").permitAll()
                // Convite para a equipe: o link (token) é a credencial.
                .requestMatchers("/api/v1/public/invites/**").permitAll()
                .requestMatchers("/api/v1/super-admin/auth/login", "/api/v1/super-admin/auth/login/2fa",
                    "/api/v1/super-admin/auth/logout").permitAll()
                .requestMatchers("/actuator/health", "/health", "/api/v1/health").permitAll()
                .requestMatchers("/swagger-ui/**", "/v3/api-docs/**").permitAll()
                .requestMatchers("/api/v1/downloads/**").permitAll()
                .requestMatchers("/api/v1/catalog/images/**").permitAll()
                // Estúdio de encartes: fundos, selos, logos e artes publicadas
                // (nomes UUID) e a página de ofertas que o mercado divulga.
                .requestMatchers(HttpMethod.GET, "/api/v1/art-files/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/public/encartes/*").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/public/confere/terms", "/api/v1/public/confere/manifest.webmanifest",
                    "/api/v1/public/confere/icon/*").permitAll()
                // Catalogo de planos: a pagina de cadastro precisa exibir os
                // limites antes de existir conta. Nao expoe dado de cliente.
                .requestMatchers(HttpMethod.GET, "/api/v1/plans").permitAll()
                // Webhook do WhatsApp: o remetente e a Meta. A verificacao usa o token
                // cadastrado e cada mensagem exige a assinatura HMAC do corpo
                // (WhatsAppWebhookController / WhatsAppChannel.validSignature).
                .requestMatchers("/api/v1/public/whatsapp/webhook").permitAll()
                // Avisos do serviço mercadoflow-whatsapp (QR Code): assinatura HMAC com
                // hora, conferida em WhatsAppSessionWebhookController.
                .requestMatchers(HttpMethod.POST, "/api/v1/public/whatsapp/session").permitAll()
                // Avisos de pagamento do Asaas: o token cadastrado no Asaas vem no header
                // asaas-access-token e é conferido em AsaasWebhookController.
                .requestMatchers(HttpMethod.POST, "/api/v1/public/asaas/webhook").permitAll()
                // Avisos de entrega do VeloMail: assinatura conferida em VeloMailWebhookController.
                .requestMatchers(HttpMethod.POST, "/api/v1/public/velomail/webhook").permitAll()
                // Servidor MCP: o cliente e um agente externo sem JWT. A autenticacao
                // e a chave MCP do mercado (McpController / McpKeyService), so leitura.
                .requestMatchers("/api/v1/mcp").permitAll()
                // API de temas de encarte para o MCP do Codex: sem JWT; a chave da
                // plataforma (mftema_...) é conferida em ThemeApiController.
                .requestMatchers("/api/v1/temas-api/**").permitAll()
                // API de integração para ERPs: token e contrato públicos; o resto exige o parceiro.
                .requestMatchers("/api/v1/partner/oauth/token", "/api/v1/partner/openapi.yaml").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/public/partners", "/api/v1/public/partners/connect/*").permitAll()
                .requestMatchers("/api/v1/partner/**").hasRole("PARTNER")
                // Pareamento do Agente Mercado Flow: o agente ainda nao tem credencial
                // alguma nestes passos. Protegido por codigo efemero de alta entropia,
                // segredo do agente e rate limit dedicado (RateLimitFilter).
                // /approve fica de fora: exige usuario autenticado.
                .requestMatchers("/api/v1/agent-pairing/start",
                                 "/api/v1/agent-pairing/claim",
                                 "/api/v1/agent-pairing/cancel").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/v1/agent-pairing/session/*").permitAll()
                .requestMatchers("/api/v1/agent/**").hasRole("AGENT")
                .requestMatchers("/api/v1/ingest/**").hasRole("AGENT")
                .requestMatchers("/api/v1/markets/**").hasAnyRole("MARKET_OWNER", "MARKET_MANAGER", "ADMIN", "SUPER_ADMIN")
                // Portal da indústria: só agregados anônimos dos produtos aprovados da empresa.
                .requestMatchers("/api/v1/industry/**").hasRole("INDUSTRY_USER")
                // Portal de vendas: vendedor, ou indústria com vendedor ligado.
                .requestMatchers("/api/v1/seller/**").hasAnyRole("SELLER_USER", "INDUSTRY_USER")
                // Coletores de catálogo (token de serviço, SEG-08): só a lista fechada
                // de CatalogServiceTokenFilter; o resto de /admin e /super-admin não.
                .requestMatchers(com.pdv2cloud.security.CatalogServiceTokenFilter::isAdminCatalogRoute)
                    .hasAnyRole("ADMIN", "SUPER_ADMIN", com.pdv2cloud.security.CatalogServiceTokenFilter.ROLE)
                .requestMatchers(com.pdv2cloud.security.CatalogServiceTokenFilter::isSuperAdminCatalogRoute)
                    .hasAnyRole("SUPER_ADMIN", com.pdv2cloud.security.CatalogServiceTokenFilter.ROLE)
                .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/v1/super-admin/**").hasRole("SUPER_ADMIN")
                .anyRequest().authenticated()
            )
            .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(apiKeyAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(hmacSignatureFilter, AgentApiKeyAuthenticationFilter.class)
            .addFilterBefore(partnerAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(catalogServiceTokenFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
            // Roda apos todos os filtros de autenticacao: popula o TenantContext e
            // valida {marketId} da URL contra o tenant do principal (isolamento estrutural)
            .addFilterAfter(tenantAccessFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(allowedOrigins.split(",")));
        // PATCH e obrigatorio: 17 rotas do sistema o usam (mudar plano, status,
        // limites, preco, bloquear usuario, editar pedido). Sem ele na lista, o
        // preflight OPTIONS do navegador e recusado e o axios reporta 403 —
        // enquanto curl, que nao faz preflight, funciona normalmente.
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("*"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }
}
