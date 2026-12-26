package com.pdv2cloud.fuseadmin;

import com.fasterxml.jackson.databind.JsonNode;
import com.pdv2cloud.security.CachedBodyHttpServletRequest;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.File;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Base64;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.support.DefaultMultipartHttpServletRequest;

/** O pedido do painel visto pelas rotas de sempre: caminho real, token do superadmin e nenhum cookie. */
class FuseAdminRequest extends HttpServletRequestWrapper {

    private static final Pattern DATA_URL = Pattern.compile("data:([\\w.+-]+/[\\w.+-]+)?(?:;[\\w=.+-]+)*;base64,(.*)", Pattern.DOTALL);

    private final String uri;
    private final String autorizacao;
    private final byte[] corpo;
    private final boolean multipart;

    FuseAdminRequest(HttpServletRequest original, String uri, String token, byte[] corpo, boolean multipart) {
        super(original);
        this.uri = uri;
        this.autorizacao = "Bearer " + token;
        this.corpo = corpo;
        this.multipart = multipart;
    }

    /** Transforma {"file":"data:image/png;base64,...","layers":"[...]"} em arquivos e campos de formulário. */
    static HttpServletRequest comArquivos(FuseAdminRequest pedido, JsonNode dados) {
        MultiValueMap<String, MultipartFile> arquivos = new LinkedMultiValueMap<>();
        Map<String, String[]> campos = new HashMap<>();
        dados.properties().forEach(e -> {
            JsonNode v = e.getValue();
            if (v.isNull()) {
                return;
            }
            String texto = v.isTextual() ? v.asText() : v.toString();
            if (texto.startsWith("data:")) {
                arquivos.add(e.getKey(), Arquivo.de(e.getKey(), texto));
            } else {
                campos.put(e.getKey(), new String[] {texto});
            }
        });
        return new DefaultMultipartHttpServletRequest(pedido, arquivos, campos, Map.of());
    }

    @Override
    public String getRequestURI() {
        return uri;
    }

    @Override
    public StringBuffer getRequestURL() {
        String original = super.getRequestURL().toString();
        int fim = original.indexOf('/', original.indexOf("://") + 3);
        return new StringBuffer(fim < 0 ? original : original.substring(0, fim)).append(uri);
    }

    @Override
    public String getServletPath() {
        return uri;
    }

    @Override
    public String getPathInfo() {
        return null;
    }

    @Override
    public Cookie[] getCookies() {
        return null;
    }

    @Override
    public String getContentType() {
        return multipart ? MediaType.MULTIPART_FORM_DATA_VALUE : super.getContentType();
    }

    @Override
    public String getHeader(String nome) {
        if ("Authorization".equalsIgnoreCase(nome)) {
            return autorizacao;
        }
        if ("Cookie".equalsIgnoreCase(nome)) {
            return null;
        }
        return multipart && "Content-Type".equalsIgnoreCase(nome) ? getContentType() : super.getHeader(nome);
    }

    @Override
    public Enumeration<String> getHeaders(String nome) {
        if ("Authorization".equalsIgnoreCase(nome) || "Cookie".equalsIgnoreCase(nome) || "Content-Type".equalsIgnoreCase(nome)) {
            String valor = getHeader(nome);
            return Collections.enumeration(valor == null ? List.of() : List.of(valor));
        }
        return super.getHeaders(nome);
    }

    @Override
    public int getContentLength() {
        return corpo.length;
    }

    @Override
    public long getContentLengthLong() {
        return corpo.length;
    }

    @Override
    public ServletInputStream getInputStream() {
        return CachedBodyHttpServletRequest.stream(corpo);
    }

    @Override
    public BufferedReader getReader() {
        return new BufferedReader(new InputStreamReader(new ByteArrayInputStream(corpo), StandardCharsets.UTF_8));
    }

    /** Arquivo que chegou como data URL. */
    record Arquivo(String campo, String tipo, byte[] conteudo) implements MultipartFile {

        static Arquivo de(String campo, String dataUrl) {
            Matcher m = DATA_URL.matcher(dataUrl);
            if (!m.matches()) {
                throw new IllegalArgumentException("Arquivo inválido");
            }
            try {
                return new Arquivo(campo, m.group(1) == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : m.group(1),
                    Base64.getMimeDecoder().decode(m.group(2)));
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("Arquivo inválido");
            }
        }

        @Override
        public String getName() {
            return campo;
        }

        @Override
        public String getOriginalFilename() {
            String fim = tipo.substring(tipo.indexOf('/') + 1).replaceAll("\\+.*", "");
            return campo + "." + ("jpeg".equals(fim) ? "jpg" : fim);
        }

        @Override
        public String getContentType() {
            return tipo;
        }

        @Override
        public boolean isEmpty() {
            return conteudo.length == 0;
        }

        @Override
        public long getSize() {
            return conteudo.length;
        }

        @Override
        public byte[] getBytes() {
            return conteudo;
        }

        @Override
        public InputStream getInputStream() {
            return new ByteArrayInputStream(conteudo);
        }

        @Override
        public void transferTo(File destino) throws IOException {
            Files.write(destino.toPath(), conteudo);
        }
    }
}
