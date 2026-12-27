package com.pdv2cloud.integration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pdv2cloud.service.AuditService;
import com.pdv2cloud.service.ai.agents.CopilotSettingsService;
import com.pdv2cloud.service.ai.agents.DecisionService;
import com.pdv2cloud.service.ai.agents.WhatsAppChannel;
import com.pdv2cloud.service.ai.platform.DailyBriefService;
import com.pdv2cloud.service.billing.NotificationService;
import com.pdv2cloud.service.whatsapp.StoreWhatsAppService;
import com.pdv2cloud.service.whatsapp.WhatsAppGateway;
import com.pdv2cloud.service.whatsapp.WhatsAppGateway.Live;
import com.pdv2cloud.service.whatsapp.WhatsAppGateway.Result;
import com.pdv2cloud.service.whatsapp.WhatsAppOutbox;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** WhatsApp da loja num PostgreSQL de verdade: conexão, fila de envio e aprovação por resposta. O serviço externo é simulado. */
@Testcontainers(disabledWithoutDocker = true)
class StoreWhatsAppIntegrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");
    private static final String OWNER = "5511987654321";
    private static NamedParameterJdbcTemplate jdbc;

    private final WhatsAppGateway gateway = mock(WhatsAppGateway.class);
    private final NotificationService notifications = mock(NotificationService.class);
    private final DecisionService decisions = mock(DecisionService.class);
    private StoreWhatsAppService store;
    private WhatsAppOutbox outbox;
    private WhatsAppChannel channel;
    private UUID market;

    @BeforeAll
    static void migrate() {
        Flyway.configure().dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
            .locations("classpath:db/migration").load().migrate();
        jdbc = new NamedParameterJdbcTemplate(new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
    }

    @BeforeEach
    void setUp() throws Exception {
        market = UUID.randomUUID();
        jdbc.update("insert into markets (id, name, is_active, created_at) values (:m, 'Mercado Teste', true, now())", Map.of("m", market));
        when(gateway.enabled()).thenReturn(true);
        store = new StoreWhatsAppService(jdbc, gateway, notifications, mock(AuditService.class));
        outbox = new WhatsAppOutbox(jdbc, gateway, notifications);
        channel = new WhatsAppChannel(jdbc, null, null, null, new CopilotSettingsService(jdbc), decisions, mock(DailyBriefService.class), null);
        var wire = WhatsAppChannel.class.getDeclaredMethod("setStoreWhatsApp", StoreWhatsAppService.class, WhatsAppGateway.class);
        wire.setAccessible(true);
        wire.invoke(channel, store, gateway);
    }

    private static Live live(String state, String qr) {
        return new Live(true, state, qr, "551133334444", "Mercado", null, 0, 40, null, null);
    }

    private void sends(Result r) {
        when(gateway.send(any(), anyString(), anyString(), anyString(), anyBoolean(), anyBoolean())).thenReturn(r);
    }

    private String statusOf(UUID ref, String... wanted) throws InterruptedException {
        String s = null;
        for (int i = 0; i < 200; i++) {
            s = outbox.last(market, "PEDIDO", ref).status();
            if (List.of(wanted).contains(s)) {
                return s;
            }
            Thread.sleep(25);
        }
        return s;
    }

    // ── Conexão ──────────────────────────────────────────────────────────

    @Test
    void conectaSoComOAvisoAceitoEMostraOQrCode() {
        assertThrows(IllegalArgumentException.class, () -> store.connect(market, null, "dono@x", "1.1.1.1"));
        verify(gateway, never()).connect(any());
        when(gateway.connect(market)).thenReturn(live("qr", "2@codigo"));
        StoreWhatsAppService.View v = store.connect(market, StoreWhatsAppService.RISK_VERSION, "dono@x", "1.1.1.1");
        assertEquals("qr", v.state());
        assertTrue(v.qrPng().startsWith("iVBOR"), "PNG em base64");
        assertFalse(store.connected(market));
        assertEquals("1.1.1.1", jdbc.queryForObject("select accepted_ip from whatsapp_connections where market_id = :m", Map.of("m", market), String.class));
    }

    @Test
    void telaCorrigeASituacaoQuandoUmAvisoSePerdeu() {
        when(gateway.status(market)).thenReturn(live("conectado", null));
        assertEquals("551133334444", store.view(market).phone());
        assertTrue(store.connected(market));
        when(gateway.status(market)).thenReturn(live("caiu", null));
        store.view(market);
        assertTrue(store.connected(market), "queda passageira não desconecta");
        when(gateway.status(market)).thenReturn(live("desligado", null));
        store.view(market);
        assertFalse(store.connected(market));
    }

    @Test
    void desconexaoPeloCelularAvisaODonoEDoPainelNao() {
        store.markConnected(market, "551133334444", "Mercado");
        when(gateway.disconnect(market)).thenReturn(live("desligado", null));
        store.disconnect(market);
        verify(notifications, never()).notify(any(), any(), any(), any(), any(), any(), any(), any(), anyBoolean());
        store.markConnected(market, "551133334444", "Mercado");
        store.lost(market, "saiu_pelo_celular");
        assertFalse(store.connected(market));
        verify(notifications).notify(eq(market), eq("WHATSAPP_OFF"), any(), any(), any(), any(), any(), any(), eq(true));
    }

    // ── Fila ─────────────────────────────────────────────────────────────

    @Test
    void enviaUmaVezSoEMarcaEnviadaDepoisDaConfirmacao() throws Exception {
        sends(new Result(true, "W1", null, null, false));
        UUID ref = UUID.randomUUID();
        outbox.enqueue(market, "PEDIDO", ref, OWNER, "Atacado", "Pedido", "dono@x");
        assertEquals("ENVIADA", statusOf(ref, "ENVIADA"));
        outbox.sweep();
        Thread.sleep(150);
        verify(gateway, times(1)).send(eq(market), anyString(), eq(OWNER), eq("Pedido"), eq(false), eq(false));
    }

    @Test
    void falhaPassageiraTentaDeNovoComAMesmaChave() throws Exception {
        sends(new Result(false, null, "desconectado", "O WhatsApp da loja está desconectado", true));
        UUID ref = UUID.randomUUID();
        WhatsAppOutbox.Delivery first = outbox.enqueue(market, "PEDIDO", ref, OWNER, "Atacado", "Pedido", "dono@x");
        for (int i = 0; i < 200 && outbox.last(market, "PEDIDO", ref).error() == null; i++) {
            Thread.sleep(25);
        }
        assertEquals("PENDENTE", outbox.last(market, "PEDIDO", ref).status());
        assertEquals(first.id(), outbox.enqueue(market, "PEDIDO", ref, OWNER, "Atacado", "Pedido", "dono@x").id(), "segundo clique não cria outro envio");
        sends(new Result(true, "W2", null, null, false));
        jdbc.update("update whatsapp_outbox set next_attempt_at = now() where id = :id", Map.of("id", first.id()));
        outbox.sweep();
        assertEquals("ENVIADA", statusOf(ref, "ENVIADA"));
        ArgumentCaptor<String> keys = ArgumentCaptor.forClass(String.class);
        verify(gateway, times(2)).send(eq(market), keys.capture(), anyString(), anyString(), anyBoolean(), anyBoolean());
        assertEquals(1, keys.getAllValues().stream().distinct().count());
    }

    @Test
    void semConfirmacaoOuVencidaParaEAvisa() throws Exception {
        sends(new Result(false, null, "incerto", "Não deu para confirmar", false));
        UUID ref = UUID.randomUUID();
        outbox.enqueue(market, "PEDIDO", ref, OWNER, "Atacado", "Pedido", "dono@x");
        assertEquals("INCERTA", statusOf(ref, "INCERTA"));
        sends(new Result(false, null, "desconectado", "desconectado", true));
        UUID old = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        jdbc.update("insert into whatsapp_outbox (id, market_id, kind, ref_id, phone, body, created_at) values (:id, :m, 'PEDIDO', :r, '5511987654321', 'x', "
            + "now() - interval '5 hours')", Map.of("id", id, "m", market, "r", old));
        outbox.sweep();
        assertEquals("FALHOU", statusOf(old, "FALHOU"));
        verify(notifications, org.mockito.Mockito.timeout(2_000).times(2))
            .notify(eq(market), eq("WHATSAPP_NOT_SENT"), any(), any(), any(), any(), any(), any(), eq(false));
    }

    // ── Avisos e respostas ───────────────────────────────────────────────

    private UUID decision(String title) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into ai_decisions (id, market_id, agent, kind, title, body, level, status, signal_hash) "
            + "values (:id, :m, 'RECEBIMENTO', 'MENSAGEM_FORNECEDOR', :t, 'Detalhe', 2, 'PENDENTE', :h)",
            Map.of("id", id, "m", market, "t", title, "h", id.toString()));
        return id;
    }

    private void optIn() {
        jdbc.update("insert into ai_copilot_prefs (market_id, whatsapp_phone, whatsapp_opt_in, quiet_start, quiet_end) values (:m, :p, true, '00:00', '00:00')",
            Map.of("m", market, "p", OWNER));
        store.markConnected(market, "551133334444", "Mercado");
        when(decisions.approve(any(), any(), anyString())).thenAnswer(i -> {
            jdbc.update("update ai_decisions set status = 'APROVADA' where id = :id", Map.of("id", i.getArgument(1)));
            return new DecisionService.Decision(i.getArgument(1), "RECEBIMENTO", "MENSAGEM_FORNECEDOR", "1", "Avisar Atacado", "", Map.of(), Map.of(),
                null, 2, true, "APROVADA", Map.of(), null, null, null, null, null, Map.of("executado", true, "enviadaPelaLoja", true), false, null);
        });
        sends(new Result(true, "W", null, null, false));
    }

    private List<String> texts() {
        ArgumentCaptor<String> t = ArgumentCaptor.forClass(String.class);
        verify(gateway, org.mockito.Mockito.atLeast(0)).send(eq(market), anyString(), eq(OWNER), t.capture(), anyBoolean(), anyBoolean());
        return t.getAllValues();
    }

    private void notifyOwner() {
        // Resumo do dia já enviado: sobra só o aviso, em qualquer hora em que o teste rode.
        jdbc.update("insert into ai_whatsapp_messages (market_id, direction, phone, kind, status) values (:m, 'OUT', :p, 'RESUMO', 'ENVIADA')",
            Map.of("m", market, "p", OWNER));
        channel.notify(market);
    }

    @Test
    void donoAprovaRespondendoSimEAMesmaRespostaSoValeUmaVez() {
        optIn();
        UUID d = decision("Avisar Atacado: 1 diferença");
        notifyOwner();
        String sent = texts().get(0);
        assertTrue(sent.contains("Avisar Atacado") && sent.matches("(?s).*\\*SIM \\d{2}\\*.*"), sent);
        clearInvocations(gateway);
        channel.inboundFromStore(market, "5511900000000", "sim", "M0");
        verify(decisions, never()).approve(any(), any(), anyString());
        channel.inboundFromStore(market, OWNER, "Sim!", "M1");
        verify(decisions).approve(market, d, "whatsapp:+" + OWNER);
        assertTrue(texts().get(0).contains("está saindo para o fornecedor"), texts().get(0));
        decision("Outra").toString();
        channel.inboundFromStore(market, OWNER, "Sim!", "M1");
        verify(decisions, times(1)).approve(any(), any(), anyString());
    }

    @Test
    void comDoisAvisosSimPerguntaQualEONumeroEscolhe() {
        optIn();
        UUID a = decision("Avisar A");
        UUID b = decision("Avisar B");
        while (Math.floorMod(a.hashCode(), 90) == Math.floorMod(b.hashCode(), 90)) {
            jdbc.update("delete from ai_decisions where id = :b", Map.of("b", b));
            b = decision("Avisar B");
        }
        notifyOwner();
        assertEquals(2, texts().size());
        clearInvocations(gateway);
        channel.inboundFromStore(market, OWNER, "ok", "M1");
        verify(decisions, never()).approve(any(), any(), anyString());
        assertTrue(texts().get(0).contains("Avisar A") && texts().get(0).contains("Avisar B"));
        channel.inboundFromStore(market, OWNER, "sim " + (10 + Math.floorMod(b.hashCode(), 90)), "M2");
        verify(decisions).approve(eq(market), eq(b), anyString());
    }

    @Test
    void pararDesligaEMensagemAutomaticaNaoGeraResposta() {
        optIn();
        channel.inboundFromStore(market, OWNER, "Olá! No momento não podemos atender.", "M1");
        verify(gateway, never()).send(any(), anyString(), anyString(), anyString(), anyBoolean(), anyBoolean());
        channel.inboundFromStore(market, OWNER, "PARAR", "M2");
        assertFalse(new CopilotSettingsService(jdbc).prefs(market).whatsappOptIn());
        clearInvocations(gateway);
        decision("Avisar A");
        assertEquals(0, channel.notify(market));
        channel.inboundFromStore(market, OWNER, "sim", "M3");
        verify(decisions, never()).approve(any(), any(), anyString());
    }

    @Test
    void numeroErradoNaoEhTentadoACadaCincoMinutos() {
        optIn();
        reset(gateway);
        when(gateway.enabled()).thenReturn(true);
        sends(new Result(false, null, "sem_whatsapp", "Este número não tem WhatsApp", false));
        decision("Avisar A");
        notifyOwner();
        channel.notify(market);
        verify(gateway, times(1)).send(any(), anyString(), anyString(), anyString(), anyBoolean(), anyBoolean());
    }
}
