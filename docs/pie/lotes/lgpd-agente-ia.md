# Lote PIE — LGPD, agente Windows, coletores e IA

**Data:** 22/10/2026 · **Protocolo:** `PROTOCOLO_UNIVERSAL_AUDITORIA_INTEGRAL_PIE.md` (§1, §5.4, §5.5, §7, §10)
**Tipo de evidência:** análise estática do repositório e testes automatizados locais. Não houve acesso à VPS, ao banco de produção nem a sistemas externos. Nenhuma afirmação abaixo vale como produção observada.

> Este relatório não declara conformidade com a LGPD. Ele mapeia o tratamento de dados que o código mostra, aponta lacunas técnicas e lista as decisões que dependem do jurídico ou do encarregado.

---

## (a) Inventário de dados pessoais

Legenda de risco: **A** alto · **M** médio · **B** baixo.

| Categoria | Onde (tabela/arquivo) | Finalidade aparente | Compartilhado com | Retenção encontrada | Risco |
|---|---|---|---|---|---|
| **CPF do consumidor final** (comprador que pede CPF na nota) | `invoices.cpf_cnpj_destinatario` (V1__initial_schema.sql:57; `Invoice.java:58-59`); gravado em `InvoiceProcessingService.java:197`; extraído no agente em `parser.py:95-97` e enviado em `watcher.py:165` | Inteligência de cliente: recompra, frequência (`CustomerIntelligenceService`) | Ninguém fora da plataforma; não volta em nenhuma API (busca por `cpfCnpj` só acha ingestão e o serviço de inteligência) | **Nenhuma.** Fica enquanto a nota existir. O limite de histórico do plano (`PlanService.java:751`) só limita o que aparece na tela, não apaga nada | **A** |
| CPF pseudonimizado (HMAC-SHA256 com salt por mercado) | `customer_profiles`, `market_customer_salts` (V45) | Agregados de recompra com k-anonimato (mín. 5 clientes) | Ninguém | Recalculado a cada execução (`delete from customer_profiles where market_id`, `CustomerIntelligenceService.java:163`) | M (pseudonimizado continua sendo dado pessoal) |
| CPF/CNPJ do consumidor na fila local do agente | `C:/ProgramData/PDV2Cloud/queue.db`, coluna `payload_json` (`queue_manager.py:12,36`) | Fila de envio offline | — | Itens `SENT` apagados após 30 dias (`main.py:230`, `queue_manager.py:246`); `PENDING`/`DEAD_LETTER` e backups `.corrupt-*.db` (`queue_manager.py:107`) **sem limite** | M |
| Endereço/telefone do destinatário e emitente da NF-e de entrada | `nfe_documents.xml` (XML completo, V58:116); `NfeXml.address()` lê `fone`/`CEP` (`NfeXml.java:182-189`) | Conferência de mercadoria (Bipaê) | SEFAZ (download DF-e), Meu Danfe (só a chave) | Enquanto a conta existir (declarado na política) | M (destinatário é o próprio mercado; emitente pode ser produtor rural/MEI com CPF) |
| Usuários: nome, e-mail, senha (hash), último login, papel | `users` (`User.java:43-81`) | Conta e acesso | Resend (e-mail transacional, `EmailService.java:22`) | Sem exclusão; só desativação (`TeamController.java:83`) | M |
| TOTP: segredo cifrado, hashes de recuperação | `users.totp_secret_enc`, `totp_recovery_hashes` (V75:12-14), `mfa_challenges` | 2FA | — | Sem limpeza de `mfa_challenges` encontrada | B |
| Convites de equipe: e-mail, nome | `team_invites` (V75:17-23) | Convite | Resend | Sem limpeza de expirados | B |
| Redefinição de senha: IP do pedido | `password_reset_tokens.request_ip` (V70:10; `PasswordResetService.java:70,98`) | Antiabuso | — | Sem limpeza encontrada | B |
| Trilha de auditoria: IP, user-agent, e-mail do ator | `audit_logs` (`AuditLog.java:54-57`), `customer_activities.actor_email`, `industry_access_log.user_email` (V78:312) | Auditoria | — | **Nenhuma** | M |
| Contatos comerciais (nome, e-mail, telefone) | `markets.contact_*`, `account_owner_email` (`Market.java:174-197`); `industries`, `commerce_sellers`, distribuidores (V78, V94) | CRM/cobrança | Asaas (nome, CPF/CNPJ, e-mail — `AsaasService.java:323-326`), Stripe | Nenhuma | B/M |
| Telefone WhatsApp do lojista e registro de mensagens | `ai_copilot_prefs.whatsapp_phone` (V64:22); `ai_whatsapp_messages.phone` (V65:24) | Avisos do Copiloto | Meta (WhatsApp Cloud API) | Nenhuma. O texto recebido **não** é gravado (`WhatsAppChannel.java:309-317`) | M |
| Pergunta ao chat de IA (texto livre) e áudio de voz | Não gravados; `ai_usage_logs` guarda só hash do contexto, tokens e erro | Copiloto/"Pergunte aos dados" | Provedores de LLM (Cerebras, Groq, NVIDIA NIM, OpenRouter, Gemini, DeepSeek, OpenAI — `AiProvider.java:19-40`); Deepgram para voz (`VoiceService.java:27,103`) | Do lado da plataforma, nada; do lado do provedor, depende do contrato/plano (camadas gratuitas) | M |
| Chaves de IA (BYOK), segredo do app WhatsApp, certificado A1 e senha | `ai_provider_credentials`, `ai_whatsapp_config.app_secret_enc`, `confere_certificates.pfx_enc/password_enc` | Integrações | — | Até remoção | B (AES-256-GCM, IV aleatório — `AiCredentialCipher.java:31-67`) |
| Logs de aplicação | `logback-spring.xml`: JSON em `logs/application.json`, MDC `userId`, `marketId` | Operação | — | 30 dias, teto 1 GB | B — busca por log com e-mail/CPF/token achou só `SubscriptionAdminService.java:210` (e-mail do superadmin que mudou o plano) |
| Logs do agente | `C:/ProgramData/PDV2Cloud/logs` | Operação | — | não verificado | B — nenhum log de payload/CPF/api_key encontrado |
| Dados do mercado para a indústria | `mf_sellout_*` (sem coluna de loja/cliente, V78:1-13) | Estudos agregados | Indústrias (agregado com k mín. de lojas) | — | B (agregado de empresa, não de pessoa) |

**Coletores (`scripts/catalog`):** coletam catálogo público de lojas (produto, preço, imagem). Não foi encontrado dado pessoal coletado.

---

## (b) Direitos do titular

| Direito | Existe | Falta |
|---|---|---|
| Exclusão de conta (Play Store) | Link no app para a seção `#exclusao` da política (`AccountScreen.tsx:51-52`); a seção existe (`privacidade.html:104-107`) e o pedido é feito **por e-mail** | Nenhum endpoint nem rotina de exclusão. Hoje o pedido vira SQL manual. Não há procedimento documentado do que apagar (usuário, mercado, notas, XML, filas, backups). |
| Exclusão a pedido do **consumidor final** (CPF na NFC-e) | O comentário de `CustomerIntelligenceService.java:37-39` diz que a exclusão "se faz apagando as linhas do hash" | O CPF em claro continua em `invoices`. Não há ferramenta para localizar e anonimizar o CPF de um titular, e o perfil é recriado na próxima execução. |
| Acesso/cópia (portabilidade) | `DataExportController` exporta dados **do mercado** (plano Profissional) | Não há exportação dos dados pessoais do **usuário** (conta, auditoria, mensagens), nem resposta a pedido de consumidor final |
| Correção | Nome/e-mail editáveis pela equipe | — |
| Revogação | Opt-out do WhatsApp por "PARAR" (`WhatsAppChannel.java:319-325`); visibilidade nominal para fabricantes é opt-in (`PartnersScreen.tsx:48-65`) | Participação nos agregados da indústria: o plano Grátis não pode sair (`SellOutAggregator.java:684`). É dado de empresa, mas a política não diz isso. |
| Retenção | Só `cleanup_sent` no agente (30 dias) e retenção de preço estadual (dado não pessoal) | Nenhum job de retenção para `audit_logs`, `password_reset_tokens`, `mfa_challenges`, `team_invites`, `ai_whatsapp_messages`, `ai_context_traces`, CPF em `invoices` |
| Política de privacidade | Só a do Bipaê: `frontend/public/bipae/privacidade.html` | Não há política do **painel MercadoFlow** nem do **agente do PDV**, que tratam CPF de consumidor. |

### Política do Bipaê × código

1. **Campos em aberto:** controlador, CNPJ, endereço, encarregado, prazos de exclusão e de resposta, provedor e país de hospedagem (`[PREENCHER]` nas linhas do controlador, de retenção e de exclusão). A política não pode ser publicada na loja assim.
2. A política diz que "o acesso aos dados de cada mercado é restrito às pessoas da conta desse mercado". O código também dá acesso ao superadmin (RLS com `app.is_admin`), aos jobs (papel dono do schema, `docker-compose.vps.yml`, serviço cron) e a parceiros integrados (`PartnerConfereController`).
3. A política não menciona: trilha de auditoria com IP e user-agent, e-mail transacional (Resend), nem o uso dos dados de custo e estoque pelos agentes de IA do painel (o Bipaê alimenta o mesmo banco).
4. Exclusão: a política promete apagar em até [prazo], mas não existe rotina técnica para isso (ver acima).
5. Coerente com o código: o leitor de código de barras não grava fotos; o certificado A1 é cifrado com AES-256-GCM; a visibilidade nominal para fabricantes é opt-in.

---

## (c) Achados

| ID | Problema | Evidência | Impacto | Prioridade | Correção | Estado |
|---|---|---|---|---|---|---|
| LGPD-01 | CPF do consumidor final guardado em claro, sem retenção, sem rotina de exclusão por titular | `Invoice.java:58-59`; `InvoiceProcessingService.java:197`; `parser.py:95-97`; nenhum `delete`/anonimização em `invoices` | Maior volume de dado pessoal da base. Em caso de vazamento, expõe CPF + hábitos de compra por loja. Não há como atender pedido do titular. | **P1** | Decidir a base legal e a finalidade (jurídico). Tecnicamente: (1) o agente enviar só o HMAC, ou o backend gravar só o HMAC e descartar o CPF; (2) job de retenção que anonimize o CPF após N dias; (3) ferramenta de anonimização por CPF. Exige migration e não é destrutiva só se for planejada, por isso não foi aplicada. | Aberto |
| LGPD-02 | Política de privacidade do Bipaê com campos `[PREENCHER]` | `privacidade.html` (controlador, encarregado, prazos, hospedagem) | Bloqueia a publicação na Play Store; política sem controlador identificado | **P1** | Preencher (jurídico/negócio) | Aberto |
| LGPD-03 | Exclusão de conta só por e-mail, sem procedimento técnico | `AccountScreen.tsx:52`; nenhum endpoint de exclusão no backend | Prazo prometido sem garantia de cumprimento; exclusão parcial (sobram XML, auditoria, fila local, backups) | **P1** | Runbook de exclusão (tabelas por `market_id`/`user_id`, ordem, backups) e, depois, um endpoint que registre o pedido e o prazo | Aberto |
| LGPD-04 | Não há política de privacidade do painel MercadoFlow nem do agente do PDV | Só existe `frontend/public/bipae/privacidade.html`; nenhuma rota `/privacidade` ou `/termos` no app | O mercado (controlador do dado do consumidor) não tem documento do operador | **P1** | Política e contrato de operador (DPA) com os mercados | Aberto |
| LGPD-05 | Nenhuma retenção para auditoria, tokens, convites, mensagens de WhatsApp e traços de IA | ausência de `delete` nessas tabelas (busca no código-fonte) | Acúmulo indefinido de IP, e-mail e telefone | P2 | Job de retenção com prazos definidos pelo encarregado (p.ex. tokens expirados: 7 dias; auditoria: prazo legal) | Aberto |
| LGPD-06 | IP da auditoria vem do primeiro valor de `X-Forwarded-For`, que o cliente controla | `AuditService.java:163-173` | IP registrado pode ser forjado (integridade da trilha) | P3 | Usar o IP resolvido pelo proxy confiável (`server.forward-headers-strategy`) | Aberto (não editei porque é infraestrutura compartilhada com o lote de segurança) |
| LGPD-07 | Provedores de LLM em camada gratuita e fora do Brasil (EUA, China) recebem perguntas em texto livre e dados de negócio; Deepgram recebe áudio de voz | `AiProvider.java:19-40`; `VoiceService.java:103` | Transferência internacional e possível uso para treino, conforme os termos de cada provedor | P2 | Avaliação jurídica; preferir planos pagos sem treino; citar na política | Aberto |
| AGT-01 | **Escalada local de privilégio pela auto-atualização:** o installer era baixado em nome fixo no temp do SYSTEM (`C:/Windows/Temp`, onde qualquer usuário cria arquivos). Um arquivo plantado com esse nome era reaproveitado ("retomada"), ficava com dono = usuário comum e, entre a validação do SHA-256 e a janela das 02:00, podia ser trocado e executado como SYSTEM | `updater.py` (versão anterior: `target = Path(tempfile.gettempdir()) / f"AgenteMercadoFlow-Setup...-{version}.exe"`) | Usuário comum do PC do caixa vira SYSTEM | **P1** | Download em pasta exclusiva `tempfile.mkdtemp(prefix="mf-update-")`, com nome imprevisível e ACL herdada só de SYSTEM/Administradores; a pasta vazia é removida na limpeza | **Corrigido** (`updater.py`, `_private_download_dir`) |
| AGT-02 | `api_key` cifrada com DPAPI de escopo **máquina** e `queue.db` com CPF em claro numa pasta que herda leitura para Usuários | `crypto.py` (`CRYPTPROTECT_LOCAL_MACHINE`, 0x04); `config.py:4-5`; `setup.iss:68` cria a pasta sem ACL própria | Qualquer usuário local consegue decifrar a chave do agente e ler os CPFs da fila | P2 | Restringir a ACL de `C:\ProgramData\PDV2Cloud` a SYSTEM e Administradores no instalador (`icacls ... /inheritance:r /grant:r *S-1-5-18:(OI)(CI)F *S-1-5-32-544:(OI)(CI)F`). A UI já roda elevada (`electron-builder.json:13`). Não apliquei porque precisa de teste do instalador numa máquina Windows limpa. | Aberto |
| AGT-03 | Se a cifragem DPAPI falhar, o agente grava a `api_key` em texto puro, só com um aviso no log | `crypto.py` (`encrypt` devolve `data` no `except`) | Chave em claro no disco | P3 | Não gravar e manter a chave só em memória quando a cifragem falhar | Aberto |
| AGT-04 | HMAC usa a própria `api_key` (que também vai no header `X-API-Key`) e não assina o timestamp | `transmitter.py:59-66,147-149`; `HmacSignatureFilter.java:58-83` | O HMAC só garante integridade do corpo; reenvio em até 5 min é possível, mas a ingestão é idempotente (DUPLICATE) | P3 | Assinar `timestamp + corpo` com um segredo distinto da chave (exige mudança coordenada do backend em `security/`, que é de outro lote) | Aberto |
| AGT-05 | SHA-256 do installer é opcional (fail-open) e vem do mesmo servidor; assinatura Authenticode é opcional no CI | `updater.py` (`_verify_checksum` aceita sem hash); `build-and-upload-installer.yml:75-88` (`$sign = $false` sem segredo) | Sem defesa contra servidor comprometido | P2 | Tornar a assinatura de código obrigatória no CI e verificar a assinatura (WinVerifyTrust) antes de executar o installer | Aberto |
| AGT-06 | TLS: não há `verify=False` em lugar nenhum; `requests` verifica certificados por padrão. Mas a `api_url` aceita `http://` | `transmitter.py`, `updater.py` (busca sem ocorrências de `verify=`) | Configuração `http://` mandaria a chave em claro. Só administrador consegue mudar o `config.json`. | P3 | Recusar `http://` fora de localhost | Aberto |
| COL-01 | Credencial de **superadmin** passada na linha de comando dos coletores (visível em `ps` do host e no `Cmd` do `docker inspect`); no harvester ainda era interpolada sem aspas dentro de `sh -c` | `docker-compose.vps.yml:242-243,275-276` (versão anterior) | Vazamento da credencial mais poderosa do sistema para quem lê processos do host; senha com caractere especial quebrava o comando | **P1** | Coletores leem `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` do ambiente (o argumento continua aceito); compose passa por `environment:` | **Corrigido** (`market_catalog_dispatcher.py`, `product_image_lookup_service.py`, `docker-compose.vps.yml`). Residual: a variável ainda aparece no `Env` do `docker inspect` para root. Recomendado: conta de serviço com escopo só de catálogo. |
| IA-01 | Texto vindo de NF-e de terceiros (nome de produto/fornecedor) entra no prompt sem instrução de que é dado, não ordem | `AiContextBuilder.java:76-77`; `ChatPrompts.java` (prompt v1) | Prompt injection pode distorcer explicação ou resposta. As ferramentas são só leitura, então o impacto se limita ao texto. | P2 | Regra explícita nos prompts de chat e de oportunidade; versões incrementadas (`chat-v2`, `v2`) para rastrear no log de uso | **Corrigido** (mitigação; não elimina o risco) |
| IA-02 | Servidor MCP devolvia `e.getMessage()` (SQL, nomes internos) ao cliente externo | `McpServer.java` (catch de `callTool`) | Vazamento de detalhe interno para agente externo | P3 | Mensagem genérica ao cliente; detalhe vai para o log e para `ai_usage_logs` | **Corrigido** |
| IA-03 | Ferramentas e autonomia: chat e MCP são só leitura (`McpServer.java:35-37,107`; o prompt proíbe ações). O nível 3 aprova sozinho rascunho de pedido, mas a decisão é determinística (`AutonomyGuard.java`: aceite do lojista, teto por ação e por dia, lista de fornecedores). O LLM ("Jev") só decide se vale avisar (`AgentRunner.java:179-216`). Aprovação por WhatsApp confere o dono da decisão (`WhatsAppChannel.java:337-344`) e a assinatura do webhook (`:253-266`). Tenant da MCP vem da chave (`McpServer.java:120`). | — | Controle adequado observado no código. Risco residual: injection pode **silenciar** um aviso com confiança alta. | P3 | Registrar a amostra de silenciamentos para revisão | Observação |
| IA-04 | Chaves BYOK: AES-256-GCM, IV aleatório por operação, chave mestra por variável de ambiente derivada por SHA-256 (sem KDF lento, aceitável para chave aleatória longa) | `AiCredentialCipher.java:20-67` | — | — | Garantir que `AI_ENCRYPTION_KEY` tenha alta entropia e procedimento de rotação | Observação |

---

## (d) Questões para o jurídico / encarregado

1. **Papel e base legal do CPF do consumidor final:** o MercadoFlow é operador dos mercados? Qual base legal o mercado usa (o CPF na nota serve ao programa fiscal e não ao marketing)? A finalidade "inteligência de recompra" é compatível? É preciso informar o consumidor no caixa?
2. **Retenção:** prazos para CPF em notas, XML de NF-e, trilha de auditoria (IP), mensagens de WhatsApp e logs. Há obrigação fiscal de guardar o XML pelo mercado e não pelo MercadoFlow?
3. **Contrato de operador (DPA)** com os mercados e com suboperadores: provedores de LLM, Deepgram, Resend, Meta, Asaas, Stripe, Meu Danfe, hospedagem.
4. **Transferência internacional** (art. 33): LLMs nos EUA e na China, camadas gratuitas com possível treino.
5. **Identificação do controlador e do encarregado** e prazos para preencher a política do Bipaê; política para o painel e para o agente.
6. **Procedimento de atendimento ao titular**, inclusive o consumidor final que não tem conta, e o que se faz com os backups.
7. **Incidentes:** não há plano de resposta documentado no repositório (comunicação à ANPD e aos titulares).

---

## (e) Testes executados

| Comando | Resultado |
|---|---|
| `python -I -m pytest --version` | pytest não instalado (`No module named pytest`) |
| `cd pdv2cloud-agent/service && python -m unittest discover -s . -p "test_*.py"` | `Ran 0 tests` / `NO TESTS RAN`. O único arquivo, `test_service_startup.py`, é um script de diagnóstico manual sem `TestCase`. O agente não tem testes automatizados. |
| Verificação ad hoc da correção AGT-01 (`scratchpad/lgpdpy/check_updater.py`, fora do repo; `requests` simulado): planta `AgenteMercadoFlow-Setup-9.9.9.exe` no temp, roda `_download()` e confere o resultado | `OK`: download foi para `mf-update-*`, sem header `Range`, arquivo plantado intacto e checksum inválido rejeitado |
| `python -m py_compile` nos dois coletores alterados; `ast.parse` com `-W error` em `updater.py` | OK |
| `docker compose -f docker-compose.vps.yml config` (variáveis fictícias) | Arquivo válido; comandos sem `--email/--password`; credencial em `environment` |
| Testes Java numa cópia (`$S/lgpd/backend`, `mvn -B -q test`) | `exit=0`; relatórios do surefire somam **411 testes, 0 falhas, 0 erros, 0 ignorados** (a linha de base era 406; a cópia inclui também alterações não commitadas de outros lotes, como `DailyAggregationJobTest` e `JwtAuthenticationFilterTest`). Os `ERROR` no log são esperados: são testes de falha simulada ("boom", "quebrado"). |

**Arquivos alterados neste lote:** `backend/src/main/java/com/pdv2cloud/service/ai/mcp/McpServer.java`, `backend/src/main/java/com/pdv2cloud/service/ai/chat/ChatPrompts.java`, `backend/src/main/java/com/pdv2cloud/service/ai/AiPrompts.java`, `pdv2cloud-agent/service/updater.py`, `scripts/catalog/market_catalog_dispatcher.py`, `scripts/catalog/product_image_lookup_service.py`, `docker-compose.vps.yml`. Sem commit, sem migration, nenhum dado apagado.

**Deploy:** a mudança do compose só vale junto com os scripts novos. Os dois vêm do mesmo checkout, porque os scripts são montados de `./scripts/catalog`. Um compose novo com scripts antigos derruba o dispatcher (`--email` obrigatório). O agente corrigido só chega às lojas com um installer novo.

## Lote 2 (22/10/2026)

| ID | Correção | Arquivos | Prova | Estado |
|---|---|---|---|---|
| AGT-03 | Falha da DPAPI não grava mais a `api_key` em claro: `encrypt` lança `EncryptionError`, a chave fica só em memória e `save_config` não escreve o valor em claro por cima do que está no disco. Configs antigas em texto puro continuam lidas. | `pdv2cloud-agent/service/crypto.py`, `config.py` | Script isolado `check_config.py` (9 verificações, inclusive DPAPI simulada fora do ar) | CORRIGIDO |
| AGT-05 | Instalador sem SHA-256 do servidor não é mais instalado (fail-closed). Conferido antes: o CI publica `.sha256` para x64 e x86 (`build-and-upload-installer.yml:112,154-157`) e os dois arquivos existem em produção. | `pdv2cloud-agent/service/updater.py` | Leitura do pipeline + `ls` em produção; sintaxe validada (`ast.parse`) | CORRIGIDO |
| AGT-06 | `api_url` com `http://` é recusada (agente em standby com erro claro no log), exceto `localhost`/`127.0.0.1`. A URL recusada nunca é gravada no disco (`save_config` só roda com URL preenchida). O instalador e o template usam `https://mercadoflow.com`. | `config.py` (`validate_api_url`), `main.py` | `check_config.py` | CORRIGIDO |
| LGPD-06 | IP da auditoria vem do `X-Real-IP` reescrito pelo nginx interno (mesma regra do `RateLimitFilter`), não do primeiro valor do `X-Forwarded-For`. | `backend/.../service/AuditService.java` | `AuditClientIpTest` (2) | CORRIGIDO |
