package com.pdv2cloud.fuseadmin;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pdv2cloud.security.JwtTokenProvider;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Porta do Fuse Control (painel único do dono), contrato Fuse Admin v1.
 *
 * O painel chama /api/fuse-admin/v1/** assinando cada pedido com FUSE_ADMIN_KEY
 * (HMAC do horário, método, caminho e corpo). Conferida a assinatura, o pedido
 * segue para as rotas de sempre como o superadmin principal, com um token de
 * um minuto: toda a segurança (papel, tenant, RLS, auditoria) continua valendo
 * e nenhum controller muda. Roda antes do Spring Security (ordem -100) para
 * que ele já veja o caminho final.
 *
 * Sem chave configurada (ou curta demais) a porta não existe: 404.
 */
@Component
@Profile("!jobs")
@Order(-200)
public class FuseAdminFilter extends OncePerRequestFilter {

    public static final String BASE = "/fuse-admin/v1";
    static final String BASICO = "/api/v1/super-admin/fuse-v1";
    static final int MIN_KEY_LENGTH = 32;
    private static final String ENTRADA = "/api" + BASE;
    private static final long JANELA_MS = 5 * 60_000;
    private static final long TOKEN_MS = 60_000;
    /** Imagem de 6 MB (limite do painel) em base64, com folga. */
    private static final int MAX_CORPO = 12 * 1024 * 1024;

    private static final Logger log = LoggerFactory.getLogger(FuseAdminFilter.class);

    /** Só estas áreas passam por /internal. O login do superadmin e a rota interna do conector, não. */
    private static final Pattern PERMITIDO = Pattern.compile("/(super-admin|admin|state-prices)(/.*)?");
    private static final Pattern NEGADO = Pattern.compile("/super-admin/(auth|fuse-v1)(/.*)?");
    /** Caminho simples: sem "..", "//", ";" nem barra ou ponto escondidos em %xx. */
    private static final Pattern CAMINHO = Pattern.compile("(/[A-Za-z0-9_.:,@~%+-]+)+");
    private static final Pattern DISFARCE = Pattern.compile("(?i)\\.\\.|/\\.(/|$)|%(2e|2f|5c|25|3b|00)");

    /** Rotas que recebem arquivo (multipart). O painel manda o arquivo como data URL dentro do JSON. */
    private static final Pattern COM_ARQUIVO = Pattern.compile("/super-admin/(catalog/products/[^/]+/image"
        + "|art/themes/[^/]+/(seal|assets|formats/[^/]+/(background|layers))|confere/icons)");

    private final byte[] chave;
    private final FuseAdminActor ator;
    private final JwtTokenProvider tokens;
    private final ObjectMapper json = new ObjectMapper();

    public FuseAdminFilter(@Value("${app.fuse-admin.key:}") String chave, FuseAdminActor ator, JwtTokenProvider tokens) {
        String k = chave == null ? "" : chave.trim();
        if (!k.isEmpty() && k.length() < MIN_KEY_LENGTH) {
            log.warn("FUSE_ADMIN_KEY com menos de {} caracteres: conector do Fuse Control desligado", MIN_KEY_LENGTH);
            k = "";
        }
        this.chave = k.isEmpty() ? null : k.getBytes(StandardCharsets.UTF_8);
        this.ator = ator;
        this.tokens = tokens;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri == null || !(uri.equals(ENTRADA) || uri.startsWith(ENTRADA + "/"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        if (chave == null) {
            erro(response, 404, "conector desligado");
            return;
        }
        byte[] corpo = request.getInputStream().readNBytes(MAX_CORPO + 1);
        if (corpo.length > MAX_CORPO) {
            erro(response, 413, "Arquivo grande demais");
            return;
        }
        String uri = request.getRequestURI();
        String caminho = uri.substring("/api".length());
        String query = request.getQueryString();
        if (!assinaturaConfere(request, caminho + (query == null ? "" : "?" + query), corpo)) {
            erro(response, 401, "assinatura inválida");
            return;
        }

        String destino = destino(caminho.substring(BASE.length()));
        if (destino == null) {
            erro(response, 404, "rota não encontrada");
            return;
        }
        UserDetails quem = ator.principal();
        if (quem == null) {
            erro(response, 503, "nenhum superadmin ativo para responder ao painel");
            return;
        }
        String token = tokens.generateToken(
            new UsernamePasswordAuthenticationToken(quem, null, quem.getAuthorities()), TOKEN_MS);

        HttpServletRequest interno;
        String rota = destino.substring("/api/v1".length());
        if ("POST".equals(request.getMethod()) && COM_ARQUIVO.matcher(rota).matches()) {
            JsonNode dados;
            try {
                dados = json.readTree(corpo);
            } catch (IOException e) {
                dados = null;
            }
            if (dados == null || !dados.isObject()) {
                erro(response, 400, "Envie o arquivo");
                return;
            }
            try {
                interno = FuseAdminRequest.comArquivos(new FuseAdminRequest(request, destino, token, new byte[0], true), dados);
            } catch (IllegalArgumentException e) {
                erro(response, 400, e.getMessage());
                return;
            }
        } else {
            interno = new FuseAdminRequest(request, destino, token, corpo, false);
        }

        chain.doFilter(interno, response);
        if (!"GET".equals(request.getMethod())) {
            log.info("fuse-control: {} {} -> {} (por {})", request.getMethod(), rota, response.getStatus(), autor(request));
        }
    }

    /** Traduz o caminho do contrato para a rota real; nulo = não existe para o painel. */
    static String destino(String caminho) {
        if (!CAMINHO.matcher(caminho).matches() || DISFARCE.matcher(caminho).find()) {
            return null;
        }
        if (caminho.equals("/internal") || caminho.startsWith("/internal/")) {
            String rota = caminho.substring("/internal".length());
            return PERMITIDO.matcher(rota).matches() && !NEGADO.matcher(rota).matches() ? "/api/v1" + rota : null;
        }
        return BASICO + caminho;
    }

    private boolean assinaturaConfere(HttpServletRequest request, String caminhoComQuery, byte[] corpo) {
        String ts = request.getHeader("X-Fuse-Timestamp");
        String assinatura = request.getHeader("X-Fuse-Signature");
        if (ts == null || assinatura == null || !ts.matches("\\d{1,15}")
            || Math.abs(System.currentTimeMillis() - Long.parseLong(ts)) > JANELA_MS) {
            return false;
        }
        return MessageDigest.isEqual(
            assinar(chave, ts, request.getMethod(), caminhoComQuery, corpo).getBytes(StandardCharsets.US_ASCII),
            assinatura.trim().getBytes(StandardCharsets.UTF_8));
    }

    static String assinar(byte[] chave, String ts, String metodo, String caminhoComQuery, byte[] corpo) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(chave, "HmacSHA256"));
            mac.update((ts + "\n" + metodo + "\n" + caminhoComQuery + "\n").getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(mac.doFinal(corpo));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Quem agiu no painel, sem quebras de linha (vai para o log). */
    private static String autor(HttpServletRequest request) {
        String quem = request.getHeader("X-Fuse-Actor");
        String limpo = quem == null ? "" : quem.replaceAll("[^\\p{L}\\p{N}@._+ -]", "");
        return limpo.isBlank() ? "painel" : limpo.substring(0, Math.min(120, limpo.length()));
    }

    private void erro(HttpServletResponse response, int status, String mensagem) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write(json.writeValueAsString(Map.of("error", mensagem)));
    }
}
