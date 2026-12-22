package com.pdv2cloud.service.art;

import com.pdv2cloud.exception.CustomExceptions;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * Versões de um tema: fotos do tema inteiro para voltar atrás.
 *
 * Arquivo de tema (fundo, selo, camada) citado por uma versão guardada não é
 * apagado quando o tema deixa de usá-lo — senão voltar a versão traria imagens
 * quebradas. Só quando a versão sai (passou das 50) o arquivo pode ir embora.
 */
@Service
public class ArtThemeVersionService {

    static final int KEEP = 50;
    static final int AUTO_MINUTES = 10;
    private static final Pattern FILE_URL = Pattern.compile(Pattern.quote(ArtFileStorage.PUBLIC_PREFIX) + "themes/[^\"\\s]+");

    private final NamedParameterJdbcTemplate jdbc;
    private final ArtFileStorage storage;

    public ArtThemeVersionService(NamedParameterJdbcTemplate jdbc, ArtFileStorage storage) {
        this.jdbc = jdbc;
        this.storage = storage;
    }

    public record Version(UUID id, LocalDateTime createdAt, String createdBy, String reason) {}

    public List<Version> list(UUID themeId) {
        return jdbc.query("select id, created_at, created_by, reason from art_theme_versions where theme_id = :id order by created_at desc",
            Map.of("id", themeId), (rs, i) -> new Version((UUID) rs.getObject("id"), ts(rs.getTimestamp("created_at")),
                rs.getString("created_by"), rs.getString("reason")));
    }

    /** Foto guardada de uma versão do tema. */
    Map<String, Object> snapshotOf(UUID themeId, UUID versionId) {
        List<String> rows = jdbc.query("select snapshot::text as s from art_theme_versions where id = :v and theme_id = :t",
            Map.of("v", versionId, "t", themeId), (rs, i) -> rs.getString("s"));
        if (rows.isEmpty()) {
            throw new CustomExceptions.NotFound("Versão não encontrada");
        }
        return ArtJson.map(rows.get(0));
    }

    /** Guarda o estado atual do tema e poda as versões além das 50 mais recentes. */
    public Version save(ArtThemeService.Theme t, String reason, String actor) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into art_theme_versions (id, theme_id, created_by, reason, snapshot) values (:id, :t, :by, :reason, cast(:s as jsonb))",
            new MapSqlParameterSource().addValue("id", id).addValue("t", t.id()).addValue("by", actor)
                .addValue("reason", reason).addValue("s", ArtJson.write(snapshot(t))));
        prune(t);
        return list(t.id()).stream().filter(v -> v.id().equals(id)).findFirst().orElseThrow();
    }

    /** Versão automática: no máximo uma a cada 10 minutos de edição. */
    void autoSave(ArtThemeService.Theme t) {
        Integer recent = jdbc.queryForObject(
            "select count(*) from art_theme_versions where theme_id = :t and created_at > now() - make_interval(mins => :m)",
            Map.of("t", t.id(), "m", AUTO_MINUTES), Integer.class);
        if (recent == null || recent == 0) {
            save(t, "auto", null);
        }
    }

    /** Arquivos citados por alguma versão guardada do tema. */
    Set<String> referencedUrls(UUID themeId) {
        Set<String> out = new HashSet<>();
        jdbc.query("select snapshot::text as s from art_theme_versions where theme_id = :t", Map.of("t", themeId),
            rs -> { out.addAll(urlsIn(rs.getString("s"))); });
        return out;
    }

    private void prune(ArtThemeService.Theme current) {
        List<UUID> old = jdbc.query(
            "select id from art_theme_versions where theme_id = :t order by created_at desc offset :keep",
            Map.of("t", current.id(), "keep", KEEP), (rs, i) -> (UUID) rs.getObject("id"));
        if (old.isEmpty()) {
            return;
        }
        Set<String> dropped = new HashSet<>();
        jdbc.query("select snapshot::text as s from art_theme_versions where id in (:ids)", Map.of("ids", old),
            rs -> { dropped.addAll(urlsIn(rs.getString("s"))); });
        jdbc.update("delete from art_theme_versions where id in (:ids)", Map.of("ids", old));
        Set<String> kept = referencedUrls(current.id());
        // shortcut: arquivo de versão podada que volte a ser usado depois (reenvio do mesmo asset) seria apagado; raro, rever se aparecer.
        kept.addAll(urlsIn(ArtJson.write(snapshot(current))));
        orphans(dropped, kept).forEach(storage::delete);
    }

    // ── Regras puras (testadas) ─────────────────────────────────────────────

    /** Arquivos que podem sair: candidatos que nada mais cita. */
    static Set<String> orphans(Collection<String> candidates, Set<String> stillReferenced) {
        Set<String> out = new LinkedHashSet<>();
        for (String url : candidates) {
            if (url != null && !stillReferenced.contains(url)) {
                out.add(url);
            }
        }
        return out;
    }

    static Set<String> urlsIn(String json) {
        Set<String> out = new HashSet<>();
        if (json == null) {
            return out;
        }
        Matcher m = FILE_URL.matcher(json);
        while (m.find()) {
            out.add(m.group());
        }
        return out;
    }

    static Map<String, Object> snapshot(ArtThemeService.Theme t) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("name", t.name());
        s.put("occasion", t.occasion());
        s.put("tags", t.tags());
        s.put("palette", t.palette());
        s.put("animation", t.animation());
        s.put("style", t.style());
        s.put("sealUrl", t.sealUrl());
        s.put("sealWidth", t.sealWidth());
        s.put("sealHeight", t.sealHeight());
        List<Map<String, Object>> formats = new ArrayList<>();
        for (ArtThemeService.ThemeFormat f : t.formats()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("format", f.format());
            m.put("backgroundUrl", f.backgroundUrl());
            m.put("width", f.width());
            m.put("height", f.height());
            m.put("regions", f.regions());
            m.put("layers", f.layers());
            formats.add(m);
        }
        s.put("formats", formats);
        return s;
    }

    private static LocalDateTime ts(Timestamp t) {
        return t == null ? null : t.toLocalDateTime();
    }
}
