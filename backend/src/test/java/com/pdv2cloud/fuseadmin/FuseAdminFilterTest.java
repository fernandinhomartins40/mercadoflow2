package com.pdv2cloud.fuseadmin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pdv2cloud.security.JwtTokenProvider;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.userdetails.User;
import org.springframework.web.multipart.MultipartHttpServletRequest;

/** Porta do Fuse Control: assinatura, lista fechada de rotas e troca do caminho. */
class FuseAdminFilterTest {

    private static final String CHAVE = "0123456789abcdef0123456789abcdef";

    private final FuseAdminActor ator = mock(FuseAdminActor.class);
    private final JwtTokenProvider tokens = mock(JwtTokenProvider.class);
    private final FuseAdminFilter filtro = new FuseAdminFilter(CHAVE, ator, tokens);
    private MockHttpServletResponse resposta;

    @BeforeEach
    void preparar() {
        when(ator.principal()).thenReturn(new User("dono@x.com", "x", List.of()));
        when(tokens.generateToken(any(), anyLong())).thenReturn("token-do-dono");
    }

    private MockHttpServletRequest pedido(String metodo, String caminho, String query, String corpo, long ts, String chave) {
        MockHttpServletRequest r = new MockHttpServletRequest(metodo, "/api" + caminho);
        r.setQueryString(query);
        byte[] b = corpo.getBytes(StandardCharsets.UTF_8);
        r.setContent(b);
        r.setContentType("application/json");
        r.addHeader("X-Fuse-Timestamp", String.valueOf(ts));
        r.addHeader("X-Fuse-Signature", FuseAdminFilter.assinar(chave.getBytes(StandardCharsets.UTF_8), String.valueOf(ts), metodo,
            caminho + (query == null ? "" : "?" + query), b));
        return r;
    }

    private HttpServletRequest passar(FuseAdminFilter f, MockHttpServletRequest r) throws Exception {
        resposta = new MockHttpServletResponse();
        MockFilterChain cadeia = new MockFilterChain();
        f.doFilter(r, resposta, cadeia);
        return (HttpServletRequest) cadeia.getRequest();
    }

    private HttpServletRequest chamar(String metodo, String caminho, String query, String corpo) throws Exception {
        return passar(filtro, pedido(metodo, caminho, query, corpo, System.currentTimeMillis(), CHAVE));
    }

    @Test
    void assinadoSegueParaARotaRealComoOSuperadmin() throws Exception {
        MockHttpServletRequest original = pedido("PATCH", "/fuse-admin/v1/internal/super-admin/users/1/status", null, "{\"active\":false}",
            System.currentTimeMillis(), CHAVE);
        original.setCookies(new jakarta.servlet.http.Cookie("pdv2cloud_token", "outro"));
        HttpServletRequest r = passar(filtro, original);

        assertThat(r.getRequestURI()).isEqualTo("/api/v1/super-admin/users/1/status");
        assertThat(r.getServletPath()).isEqualTo("/api/v1/super-admin/users/1/status");
        assertThat(r.getHeader("Authorization")).isEqualTo("Bearer token-do-dono");
        assertThat(r.getCookies()).isNull();
        assertThat(new String(r.getInputStream().readAllBytes(), StandardCharsets.UTF_8)).isEqualTo("{\"active\":false}");
    }

    @Test
    void rotasDoContratoVaoParaOControllerDoConector() throws Exception {
        assertThat(chamar("GET", "/fuse-admin/v1/users", "q=ana&page=2", "").getRequestURI()).isEqualTo("/api/v1/super-admin/fuse-v1/users");
        assertThat(chamar("GET", "/fuse-admin/v1/internal/state-prices/stats", null, "").getRequestURI()).isEqualTo("/api/v1/state-prices/stats");
    }

    @Test
    void recusaAssinaturaErradaAlteradaOuVelha() throws Exception {
        long agora = System.currentTimeMillis();
        assertThat(passar(filtro, pedido("GET", "/fuse-admin/v1/users", null, "", agora, CHAVE + "x"))).isNull();
        assertThat(resposta.getStatus()).isEqualTo(401);
        assertThat(passar(filtro, pedido("GET", "/fuse-admin/v1/users", null, "", agora - 6 * 60_000, CHAVE))).isNull();
        assertThat(resposta.getStatus()).isEqualTo(401);

        MockHttpServletRequest trocado = pedido("POST", "/fuse-admin/v1/users/1/actions", null, "{\"action\":\"block\"}", agora, CHAVE);
        trocado.setContent("{\"action\":\"unblock\"}".getBytes(StandardCharsets.UTF_8));
        assertThat(passar(filtro, trocado)).isNull();
        assertThat(resposta.getStatus()).isEqualTo(401);

        MockHttpServletRequest semAssinatura = new MockHttpServletRequest("GET", "/api/fuse-admin/v1/users");
        assertThat(passar(filtro, semAssinatura)).isNull();
        assertThat(resposta.getStatus()).isEqualTo(401);
    }

    @Test
    void soAbreAsAreasDaLista() {
        assertThat(FuseAdminFilter.destino("/internal/super-admin/overview")).isNotNull();
        assertThat(FuseAdminFilter.destino("/internal/admin/stats")).isNotNull();
        for (String fora : List.of("/internal", "/internal/markets/1", "/internal/auth/login", "/internal/super-admin/auth/login",
            "/internal/super-admin/fuse-v1/users", "/internal/super-admin/../markets/1", "/internal/super-admin/%2e%2e/markets",
            "/internal/super-admin//auth/login", "/internal/super-admin/x;/auth", "/internal/super-admin/a%2Fb", "/internal/super-administrador", "")) {
            assertThat(FuseAdminFilter.destino(fora)).as(fora).isNull();
        }
    }

    @Test
    void arquivoEmDataUrlViraMultipart() throws Exception {
        HttpServletRequest r = chamar("POST", "/fuse-admin/v1/internal/super-admin/art/themes/1/formats/STORY/layers", null,
            "{\"composite\":\"data:image/png;base64,aGk=\",\"layers\":\"[]\"}");

        assertThat(r).isInstanceOf(MultipartHttpServletRequest.class);
        assertThat(r.getContentType()).startsWith("multipart/form-data");
        var arquivo = ((MultipartHttpServletRequest) r).getFile("composite");
        assertThat(arquivo).isNotNull();
        assertThat(arquivo.getContentType()).isEqualTo("image/png");
        assertThat(arquivo.getBytes()).isEqualTo("hi".getBytes(StandardCharsets.UTF_8));
        assertThat(r.getParameter("layers")).isEqualTo("[]");

        assertThat(chamar("POST", "/fuse-admin/v1/internal/super-admin/confere/icons", null, "{\"icon192\":\"data:nada\"}")).isNull();
        assertThat(resposta.getStatus()).isEqualTo(400);
    }

    @Test
    void semChaveOuSemSuperadminNaoResponde() throws Exception {
        for (String chave : new String[] {"", null, "curta"}) {
            assertThat(passar(new FuseAdminFilter(chave, ator, tokens),
                pedido("GET", "/fuse-admin/v1/users", null, "", System.currentTimeMillis(), "curta"))).isNull();
            assertThat(resposta.getStatus()).isEqualTo(404);
        }
        when(ator.principal()).thenReturn(null);
        assertThat(chamar("GET", "/fuse-admin/v1/users", null, "")).isNull();
        assertThat(resposta.getStatus()).isEqualTo(503);
    }

    @Test
    void outrasRotasPassamIntactas() throws Exception {
        MockHttpServletRequest r = new MockHttpServletRequest("GET", "/api/v1/health");
        assertThat(passar(filtro, r)).isSameAs(r);
    }
}
