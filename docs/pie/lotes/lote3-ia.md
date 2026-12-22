# Lote 3: IA só com provedores pagos (LGPD-07)

Decisão do dono (22/10/2026): a IA usa só provedores pagos, e os provedores e modelos de camada gratuita ficam desligados.

## Mapa da camada gratuita (antes)

| Onde | O que | Evidência |
|---|---|---|
| BYOK `AiProvider` | OPENROUTER tinha como padrão `meta-llama/llama-3.3-70b-instruct:free`. Toda credencial OpenRouter sem modelo escolhido usava esse modelo gratuito. | `AiProvider.java` (linha OPENROUTER, versão anterior) |
| BYOK `AiProvider` | CEREBRAS, GROQ, NVIDIA_NIM e GEMINI foram incluídos por causa da cota gratuita (`hasFreeTier = true`; o comentário cita "1M tokens/dia", "free sem cartão" e "plano free permanente") | `AiProvider.java:10-31` (versão anterior) |
| UI BYOK | O selo "GRÁTIS" e o texto "— tem plano gratuito" ofereciam o grátis como vantagem, e o formulário vinha com GROQ já escolhido | `AiSettingsCard.tsx` |
| Plataforma (catálogo no banco) | Nenhum modelo gratuito no seed: `deepseek-flash` e `deepseek-v4-pro` (DeepSeek, pago), `qwen/qwen3.7-flash` (OpenRouter, pago), `jev-latest` e `nova-3` (Deepgram, pago) | V61, V63, V64, V66, V68, V69 |
| Plataforma (painel do superadmin) | `saveRoute`, `saveFallback` e `saveProvider` aceitavam `:free`, porque a regex `[A-Za-z0-9._:/-]+` permite o sufixo | `AiPlatformConfig.java` |
| Arte (`PlatformAiService`) | Usa só o DeepSeek, que é pago | `PlatformAiService.java:27-29` |
| Voz | Usa o Deepgram, que é pago, mas a chamada não mandava `mip_opt_out`. Sem esse parâmetro, o áudio entra no programa de melhoria de modelo do Deepgram. | `VoiceService.java:103` |

## Correções

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| LGPD-07a: modelo gratuito em qualquer caminho | Nova regra `AiProvider.isFreeModel` (sufixo `:free` ou `openrouter/free`). O orquestrador pula credencial BYOK com modelo gratuito em `interpret` e `resolveCredential` (chat), e `testCredential` recusa sem chamar o provedor. | `AiProvider.java`, `AiOrchestrator.java` | `PaidModelsOnlyTest` (7 testes, 0 falhas) | Corrigido |
| LGPD-07b: roteamento e reserva da plataforma | `AiGate.decide` devolve o novo motivo `FREE_MODEL` quando o modelo da rota (ou o padrão do provedor) é gratuito. `attempts` deixa as reservas gratuitas de fora. | `AiGate.java` | `PaidModelRoutingTest` (4 testes, 0 falhas) | Corrigido |
| LGPD-07c: cadastro | O cadastro BYOK (`save`), o religar (`setEnabled`) e o painel do superadmin (`saveProvider`, `saveRoute`, `saveFallback`) recusam modelo gratuito, com a mensagem `FREE_MODEL_REFUSED` | `AiCredentialService.java`, `AiPlatformConfig.java` | `PaidModelsOnlyTest.cadastroRecusaModeloGratuito` | Corrigido |
| LGPD-07d: padrão do catálogo | O padrão do OpenRouter passou a ser `qwen/qwen3.7-flash`, o mesmo modelo pago da reserva da V69 | `AiProvider.java` | `nenhumPadraoDoCatalogoEGratuito` | Corrigido |
| LGPD-07e: dados no banco | A V104 desliga, sem apagar nada: reservas e rotas com modelo gratuito, provedor da plataforma com padrão gratuito (no OpenRouter, o padrão vira o qwen pago) e credenciais BYOK com modelo gratuito ou OpenRouter sem modelo (que usavam o `:free` antigo). Assim o lojista não paga um modelo que não escolheu. O motivo aparece na tela em `last_check_error`. | `V104__ai_paid_models_only.sql` | Não rodei a V104 contra um Postgres, porque o Docker local está quebrado. Fica para o CI. | Corrigido (falta validar no CI) |
| LGPD-07f: OpenRouter | As chamadas ao OpenRouter levam `provider.data_collection = "deny"`, para só ir a provedores que não guardam nem treinam com os dados | `LlmClient.java` (`providerOptions`) | `openRouterPedeProvedorQueNaoGuardaDados` | Corrigido |
| LGPD-07g: Deepgram | `mip_opt_out=true` na URL `/v1/listen`. O Deepgram é pago e já usa a chave da plataforma; não há plano gratuito no código. | `VoiceService.java` | `VoiceServiceTest` (6 testes, 0 falhas, com assert novo de `mip_opt_out=true`) | Corrigido |
| LGPD-07h: texto da tela | Saíram o selo "GRÁTIS" e o "tem plano gratuito". Entrou o aviso "Use uma conta paga… nos planos gratuitos o serviço pode usar os dados da sua loja para treinar a IA… modelos gratuitos não são aceitos". | `frontend/src/components/settings/AiSettingsCard.tsx` | `npm run typecheck`: exit 0. `npm run build`: exit 0. | Corrigido |
| Fallback determinístico | Sem provedor pago, sai o texto do sistema e nenhuma chamada externa é feita | Testes | `chaveSoComModeloGratuitoCaiNoTextoDoSistema`, `plataformaComModeloGratuitoESemChavePropriaDaTextoDoSistema` | Corrigido |

Suíte do backend (cópia em scratchpad/ia, `mvn -B -q test`): **515 testes, 1 falha, 7 ignorados**. A falha é `ScheduledCronZoneTest.todoCronDeclaraOFusoDeBrasilia` (encontrou 0 crons), um teste de outro agente sobre os jobs de cron, que estavam em edição. Não toca nos meus arquivos. Os testes de IA passaram todos: `AiOrchestratorTest` 15, `ModelChainTest` 3, `LlmClientProviderOptionsTest` 3, `AiGateAccountStateTest` 3, `VoiceServiceTest` 6, `PaidModelsOnlyTest` 7 e `PaidModelRoutingTest` 4.

## Pendências

1. **Plano da chave BYOK:** a API não mostra se a chave do lojista no Groq, Cerebras, NVIDIA NIM ou Gemini é de conta paga ou gratuita. Mantive esses provedores no catálogo (BYOK com conta paga continua funcionando) e a tela pede conta paga. Se o dono quiser tirar esses provedores do catálogo, é só remover as linhas da enum, mas as credenciais que existem cairiam no texto do sistema. Para isso é preciso uma decisão do dono. O NVIDIA NIM (`integrate.api.nvidia.com`) é um ponto de prototipagem gratuito. É o primeiro candidato a sair.
2. **`data_collection=deny` no OpenRouter:** se nenhum provedor do `qwen/qwen3.7-flash` aceitar a regra, a reserva falha e o lojista recebe o texto do sistema. Depois do deploy, confira no "Testar" do painel do superadmin.
3. **Deepgram e `mip_opt_out`:** pode mudar o preço por minuto, conforme o contrato. Confira na conta.
4. **DeepSeek (China) e OpenRouter/OpenAI (EUA):** continua havendo transferência internacional (art. 33). É assunto do jurídico, não do código.
5. **V104:** não foi validada contra o banco nesta máquina (Docker quebrado). Fica para o CI.
