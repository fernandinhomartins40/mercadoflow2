-- WhatsApp da própria loja, conectado por QR Code (sem a API oficial da Meta).
-- A sessão (chaves do aparelho) fica só no serviço mercadoflow-whatsapp; aqui
-- ficam a situação, o aceite do risco e a fila de mensagens que o dono mandou
-- enviar.

CREATE TABLE whatsapp_connections (
    market_id        UUID PRIMARY KEY REFERENCES markets (id) ON DELETE CASCADE,
    status           VARCHAR(16) NOT NULL DEFAULT 'DESLIGADO',  -- DESLIGADO | CONECTANDO | CONECTADO
    phone            VARCHAR(20),
    display_name     VARCHAR(120),
    connected_at     TIMESTAMP,
    disconnected_at  TIMESTAMP,
    reason           VARCHAR(60),
    -- Aceite do aviso de que a conexão não é oficial e pode bloquear o número.
    accepted_at      TIMESTAMP,
    accepted_by      VARCHAR(255),
    accepted_ip      VARCHAR(45),
    accepted_version VARCHAR(20),
    updated_at       TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Cada linha é uma mensagem que alguém da loja mandou enviar. A situação sai
-- daqui para a tela: "enviado" só depois de o WhatsApp confirmar.
CREATE TABLE whatsapp_outbox (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    market_id        UUID NOT NULL REFERENCES markets (id) ON DELETE CASCADE,
    kind             VARCHAR(24) NOT NULL,                      -- PEDIDO | RECEBIMENTO
    ref_id           UUID,                                      -- pedido ou decisão
    phone            VARCHAR(20) NOT NULL,
    recipient        VARCHAR(160),
    body             TEXT NOT NULL,
    status           VARCHAR(16) NOT NULL DEFAULT 'PENDENTE',   -- PENDENTE | ENVIANDO | ENVIADA | FALHOU | INCERTA
    attempts         INTEGER NOT NULL DEFAULT 0,
    next_attempt_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    error            VARCHAR(300),
    wamid            VARCHAR(160),
    created_by       VARCHAR(255),
    created_at       TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP NOT NULL DEFAULT NOW(),
    sent_at          TIMESTAMP
);
CREATE INDEX idx_whatsapp_outbox_ref ON whatsapp_outbox (market_id, ref_id, created_at DESC);
CREATE INDEX idx_whatsapp_outbox_open ON whatsapp_outbox (next_attempt_at) WHERE status IN ('PENDENTE', 'ENVIANDO');
-- Dois cliques em "enviar" não viram duas mensagens.
CREATE UNIQUE INDEX uq_whatsapp_outbox_open_ref ON whatsapp_outbox (market_id, kind, ref_id)
    WHERE status IN ('PENDENTE', 'ENVIANDO') AND ref_id IS NOT NULL;

ALTER TABLE whatsapp_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON whatsapp_connections FOR ALL USING (
    current_setting('app.is_admin', true) = 'true'
    OR market_id = NULLIF(current_setting('app.current_market', true), '')::uuid);
ALTER TABLE whatsapp_outbox ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON whatsapp_outbox FOR ALL USING (
    current_setting('app.is_admin', true) = 'true'
    OR market_id = NULLIF(current_setting('app.current_market', true), '')::uuid);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mercadoflow_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_connections, whatsapp_outbox TO mercadoflow_app;
    END IF;
END $$;
