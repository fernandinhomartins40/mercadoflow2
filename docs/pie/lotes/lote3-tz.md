# Lote 3 — tz (PERF-09: crons no horário de Brasília)

Contêineres em UTC; oito `@Scheduled(cron=...)` sem `zone` disparavam no horário UTC. Decisão do dono: crons no horário de Brasília. O fuso da JVM e do contêiner NÃO foi alterado (os `LocalDateTime.now()` gravados no banco continuam em UTC).

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| PERF-09 zone | `zone = "America/Sao_Paulo"` nos 8 crons que não tinham (os outros 10 já tinham). Total: 18 crons, todos com zone | `job/DailyAggregationJob`, `MarketBasketAnalysisJob`, `ProductIntelligenceJob`, `OpportunityDetectionJob`, `MLPredictionJob`, `OutcomeEvaluationJob`, `WeeklyDigestJob`, `DunningJob` | `ScheduledCronZoneTest`: 1 teste, 0 falhas. Prova negativa: tirando o zone do DunningJob na cópia, o teste falha com `Expecting empty but was: ["DunningJob.run (0 0 9 * * *)"]` | Feito |
| PERF-09 dia comercial | `LocalDate.now()` → `LocalDate.now(America/Sao_Paulo)` no "ontem" da agregação e no "hoje" da previsão (`data_emissao` guarda a hora local da nota, sem o offset: `DateUtils.parseFlexible`) | `DailyAggregationJob.java` (constante `ZONE`), `MLPredictionJob.java`, `DailyAggregationJobTest.java` (usa a mesma zona; sem isso falharia no CI em UTC entre 21h e 24h de Brasília) | `DailyAggregationJobTest`: 2 testes, 0 falhas | Feito |
| Guarda contra regressão | Teste por reflexão: varre `com.pdv2cloud` (ignorando @Profile/@ConditionalOnProperty) e falha se algum `@Scheduled(cron)` não tiver `zone = "America/Sao_Paulo"`; exige pelo menos 18 crons encontrados para não passar vazio | `backend/src/test/java/com/pdv2cloud/job/ScheduledCronZoneTest.java` (novo) | ver acima | Feito |

Suíte completa (cópia própria, `mvn -B -q test`): 549 testes, 3 falhas, 0 erros, 7 ignorados. As 3 falhas estão em `StripeWebhookOrderingTest`, um teste novo de outro agente ainda sem commit, com `StripeWebhookController`/`StripeService` em edição. Não têm relação com este item.

## Horários (Brasília, UTC-3, sem horário de verão)

| Job | Antes (disparo real em Brasília) | Agora |
|---|---|---|
| DailyAggregationJob | 23:00 (véspera) | 02:00 |
| MarketBasketAnalysisJob | 23:30 (véspera) | 02:30 |
| ProductIntelligenceJob | 00:00 | 03:00 |
| OpportunityDetectionJob | 00:30 | 03:30 |
| MLPredictionJob | 01:00 | 04:00 |
| OutcomeEvaluationJob (segunda) | 01:00 de segunda | 04:00 de segunda |
| WeeklyDigestJob (segunda) | 02:00 de segunda | 05:00 de segunda |
| DunningJob | 06:00 | 09:00 |

Conferência da lógica de data: com os disparos novos (02:00–09:00 em Brasília = 05:00–12:00 UTC), a data UTC é igual à data de Brasília. Por isso os `LocalDate.now()` dos serviços chamados (WeeklyDigestService "semana passada", ForecastAccuracyService, ProductIntelligenceMaterializer, DunningService) continuam corretos. Antes estavam errados: às 23:00 de Brasília a data UTC já era o dia seguinte, e o "ontem" da agregação era o dia ainda em andamento (o recálculo de 7 dias corrigia na noite seguinte). Nenhum job de fim de mês com cron.

## Colisões (o agendador tem pool de 3 threads, `application-jobs.yml`, então não é série numa thread só)

Antes, a cadeia noturna (23:00–01:00) e os jobs que já estavam em Brasília (03:10–08:15) não se cruzavam. Agora se intercalam:
- 03:30: OpportunityDetectionJob e ConfereDataJob.aggregate disparam no mesmo minuto.
- 04:00: MLPredictionJob e, às segundas, OutcomeEvaluationJob (os dois já coincidiam antes).
- 03:00–04:40 também rodam LocalPriceJob 03:10, IndustryDataJob 03:50, StatePriceRetentionJob 04:20, CopilotAgentsJob.learn 04:30 e LegacyStatePriceCleanupJob 04:40, além dos de intervalo fixo (vigília dos agentes a cada 5 min, Confere backfill, etc.). Com 3 threads, os pesados podem ficar na fila.
- Dependência: CopilotAgentsJob.learn (04:30, diário) lê os resultados que OutcomeEvaluationJob (04:00 de segunda) mede. Antes havia 3h30 de folga; agora são 30 min. Se a avaliação demorar mais, a lição de segunda usa os dados da semana anterior (corrige-se no dia seguinte).
- CopilotBriefJob (06:00) continua depois da cadeia (que termina por volta das 04:xx).

## Pendências
- Avaliar se OpportunityDetectionJob deve sair de 03:30 (ex.: 03:35) e se a avaliação de segunda deve ir para 03:45, para aliviar o pico e garantir a ordem antes do learn das 04:30. Mexer nisso é decisão de produto, então não mudei.
- `WeeklyDigestService.generateForLastWeek` usa `LocalDate.now()` sem zona. No job está certo, mas uma chamada sob demanda entre 21h e 24h de domingo (Brasília) pegaria a semana errada. Ficou fora do escopo do arquivo.
