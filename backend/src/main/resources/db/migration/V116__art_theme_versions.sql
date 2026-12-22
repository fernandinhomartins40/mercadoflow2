-- Versões dos temas de encarte: uma foto do tema inteiro (nome, cores,
-- animação, estilo, selo e formatos com áreas e camadas) ao publicar, ao
-- salvar à mão, antes de restaurar e, no máximo a cada 10 minutos, enquanto o
-- tema é editado. Ficam as 50 mais recentes por tema.
CREATE TABLE IF NOT EXISTS art_theme_versions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    theme_id    UUID NOT NULL REFERENCES art_themes(id) ON DELETE CASCADE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by  VARCHAR(255),
    reason      VARCHAR(20) NOT NULL CHECK (reason IN ('publish', 'auto', 'manual', 'before-restore')),
    snapshot    JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_art_theme_versions_theme ON art_theme_versions (theme_id, created_at DESC);

DO $$
DECLARE
    app_role TEXT := 'mercadoflow_app';
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = app_role) THEN
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON art_theme_versions TO %I', app_role);
    END IF;
END $$;
