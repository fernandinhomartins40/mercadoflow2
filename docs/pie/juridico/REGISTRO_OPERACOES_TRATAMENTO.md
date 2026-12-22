# Registro das operações de tratamento de dados pessoais (art. 37 da LGPD)

**Agente de tratamento:** FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, Sociedade Limitada, microempresa, sede em Guarapuava/PR. Sócio administrador: Luiz Fernando Martins Oliveira.
**Encarregado:** Luiz Fernando Martins Oliveira, fuseagencia10@gmail.com (ver `ATO_NOMEACAO_ENCARREGADO.md`).
**Produtos cobertos:** painel MercadoFlow (web), app Bipaê (Android e web) e agente Windows do PDV.
**Versão:** 2026-10-22 (minuta) · **Revisão:** a cada mudança de produto, de fornecedor ou de prazo, e pelo menos uma vez por ano.

> **Aviso:** este registro foi preparado por assistente de IA com método de advocacia e não substitui a revisão de advogado inscrito na OAB. Antes de assinar e de apresentar à ANPD, peça a um advogado que o revise.

---

## 1. Como ler este registro

- **Fontes:** o que o sistema faz hoje, conforme `docs/pie/lotes/lgpd-agente-ia.md`, os lotes `lote3-ret`, `lote3-del`, `lote3-ia`, `lote4-aceite`, `lote4-export`, `lote4-priv`, `lote4-bill4`, o `deploy/backup-daily.sh`, o `PARECER_LGPD.md` e o `DPA_OPERADOR.md`. Ninguém olhou o banco de produção para fazer este registro. Os volumes de titulares ficam como campo a preencher.
- **Modelo:** usa os campos do modelo de registro simplificado que a ANPD publicou para agentes de pequeno porte (contatos, finalidade e hipótese legal, categorias de titulares, dados pessoais, compartilhamento, medidas de segurança e prazo de armazenamento) e acrescenta origem, papel e transferência internacional. **Não conta com as flexibilizações da Res. CD/ANPD 2/2022**: como diz o parecer (seção 1), o tratamento pode ser considerado de alto risco (larga escala de CPF de consumidores, perfil de consumo e IA). Por isso o registro é completo e os prazos usados são os simples.
- **Papel:** em cada operação está escrito se a FUSE é **controladora** (decide sobre o dado) ou **operadora** (trata em nome do mercado, conforme o art. 39 e o DPA). Quando a FUSE é operadora, a base legal e o teste de legítimo interesse são do mercado. Este registro traz um modelo para o mercado usar (seção 4.2).
- **Pendências:** cada operação tem um campo "Pendências". O que estiver ali **não** está resolvido e não deve ser apresentado como resolvido.

## 2. Medidas de segurança comuns (valem para todas as operações)

Para não repetir em cada tabela, as medidas abaixo são chamadas de **MS-Base**:

| # | Medida | Situação |
|---|---|---|
| MS-1 | Servidor único (VPS da Hostinger no Brasil), com os serviços em contêineres Docker e o banco PostgreSQL num contêiner próprio, sem porta exposta à internet | Implementado |
| MS-2 | HTTPS/TLS em todo o tráfego entre agente, app, painel e servidor; o agente recusa `http://` fora de localhost | Implementado |
| MS-3 | Isolamento por mercado no banco (Row Level Security, política `tenant_isolation`). Superadmin e jobs passam pela RLS com papel próprio, e o acesso administrativo fica na auditoria | Implementado |
| MS-4 | Senhas com hash de mão única; 2FA (TOTP) opcional, com segredo cifrado e códigos de recuperação com hash; sessões derrubadas quando as credenciais mudam; limite de tentativas no login | Implementado |
| MS-5 | Segredos (chaves BYOK de IA, segredo do app WhatsApp, certificado A1 e senha) cifrados com AES-256-GCM e IV aleatório; chave mestra em variável de ambiente | Implementado |
| MS-6 | Controle de acesso por papel na equipe (Dono, Gerente, Comprador, Conferente, Financeiro, Leitura) | Implementado |
| MS-7 | Trilha de auditoria (`audit_logs`), com IP vindo do proxy confiável (X-Real-IP) | Implementado |
| MS-8 | Logs de aplicação em JSON por 30 dias (teto de 1 GB), sem CPF, senha nem token | Implementado |
| MS-9 | Backup diário do banco (`pg_dump`) conferido com `pg_restore -l`, pasta com permissão 700 e arquivos com 600, guardado por 14 dias; backup semanal da Hostinger | Implementado. **Lacuna:** o backup diário fica na mesma VPS e não é cifrado. Ver PRI, seção 9 |
| MS-10 | Retenção automática (`PersonalDataRetentionJob`, 01:30 de Brasília) e exclusão de conta (`AccountDeletionJob`, 01:15) | Implementado |
| MS-11 | Agente do PDV: chave de API cifrada com DPAPI (sem gravar em claro se a cifragem falhar), mensagens assinadas com HMAC, atualização só com SHA-256 conferido (fail-closed), pasta `C:\ProgramData\PDV2Cloud` restrita a SYSTEM e Administradores pelo instalador | Implementado. A assinatura de código (Authenticode) ainda é opcional no CI |
| MS-12 | Provedores de IA só pagos; OpenRouter com `data_collection=deny`; Deepgram com `mip_opt_out=true`; o CPF de consumidor não vai para a IA | Implementado |
| MS-13 | Política de privacidade, termos e DPA com aceite registrado (versão, data e hora, IP, navegador) | Implementado (V106) |

**Medidas administrativas a formalizar:** política interna de segurança e de acesso ao servidor (quem tem a senha root e as chaves SSH, onde ficam, como trocar); termo de sigilo para quem prestar suporte; teste de restauração do backup; este registro e o plano de incidentes assinados.

## 3. Operadores, terceiros e transferência internacional

| Empresa | Serviço | País do tratamento | Dados que recebe | Mecanismo de transferência hoje | Situação |
|---|---|---|---|---|---|
| Hostinger | VPS e backup semanal | Brasil | Todos (armazenamento) | Não há transferência | Guardar os termos aceitos; conferir quem da Hostinger tem acesso remoto (A7) |
| Asaas | Cobrança | Brasil | Nome, CPF ou CNPJ e e-mail de quem paga; valores | Não há transferência | Guardar os termos aceitos (A7) |
| Meu Danfe | Consulta de NF-e pela chave | Brasil | Só a chave de acesso | Não há transferência | Guardar os termos aceitos (A7) |
| Sefaz (DF-e) | Download de NF-e de compra com o certificado do mercado | Brasil | CNPJ do mercado e certificado | Não há transferência | Autoridade pública; não é operador da FUSE |
| Resend | E-mail transacional | EUA | Nome, e-mail, texto do e-mail | Art. 33, IX (execução do contrato com o titular), fraco para usuários da equipe | **Cláusulas-padrão da ANPD (CPC) pendentes (A3)** |
| OpenRouter | Roteamento de IA | EUA e país do modelo escolhido | Números da loja, nomes de produtos e fornecedores, pergunta do usuário | Art. 33, IX | **CPC pendentes (A3)** |
| OpenAI | Modelos de IA | EUA | Idem | Art. 33, IX | **CPC pendentes (A3)** |
| DeepSeek | Modelos de IA e Arte | China | Idem | Art. 33, IX | **CPC pendentes (A3)**; termos de uso de dados a conferir (R4) |
| Deepgram | Transcrição de voz | EUA | Áudio da pergunta | Art. 33, IX | **CPC pendentes (A3)** |
| Meta (WhatsApp Cloud API) | Avisos ao lojista | EUA | Telefone e texto dos avisos sobre a loja | Art. 33, VIII (consentimento específico e em destaque, registrado na V107) | CPC recomendadas (A3) |
| Google (Gmail) | Caixa de e-mail do encarregado e do suporte (`fuseagencia10@gmail.com`) | EUA e outros | Pedidos de titulares, mensagens de suporte e o que vier anexado | Art. 33, IX | **Não está na lista de operadores da política nem do DPA.** Incluir na política ou trocar por e-mail de domínio próprio com provedor que ofereça CPC (A4) |
| Provedores BYOK (Groq, Cerebras, NVIDIA NIM, Gemini e os acima, quando o mercado usa chave própria) | IA com a conta do próprio mercado | Conforme o provedor | Os mesmos dados da IA | O mercado contrata direto com o provedor; a FUSE envia por instrução dele | Explicar na política e no DPA que, no BYOK, o contrato com o provedor é do mercado |

**Regra para todas as linhas com "CPC pendentes":** o prazo da Res. CD/ANPD 19/2024 para incorporar as cláusulas-padrão venceu em 23/08/2025. Enquanto não houver CPC assinadas, a transferência se apoia só no art. 33, IX, que serve para quem contratou, mas é fraco para os usuários da equipe. É o risco R1 do parecer.

---

## 4. Operações de tratamento

### OP-01. Conta, login e equipe (painel e Bipaê)

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Criar e manter a conta, autenticar, aplicar 2FA, recuperar senha, convidar e gerenciar membros da equipe, transferir a titularidade |
| Base legal | Dono ou representante que contrata: art. 7º, V (execução de contrato). Membros da equipe convidados pelo mercado: art. 7º, IX (legítimo interesse da FUSE em dar acesso seguro a quem o cliente indicou; **LIA-01**). IP do pedido de nova senha: art. 7º, IX (antiabuso; **LIA-03**) |
| Titulares | Donos, gerentes e funcionários dos mercados; usuários dos portais de indústria e de vendedor; superadmins da FUSE |
| Dados | Nome, e-mail, senha (hash), papel, último login, segredo TOTP (cifrado), hashes de recuperação, desafios de 2FA, tokens de nova senha com IP do pedido, convites (nome e e-mail do convidado, quem convidou) |
| Origem | O próprio titular (cadastro) ou o dono do mercado (convite) |
| Compartilhamento | Resend (e-mails de convite, nova senha e confirmação) |
| Transferência internacional | EUA (Resend). Mecanismo: art. 33, IX. CPC pendentes |
| Retenção | Conta: enquanto ativa. Tokens de nova senha, desafios de 2FA e convites: apagados 90 dias depois de vencerem. Exclusão: acesso bloqueado na hora e anonimização em 30 dias (OP-11). Membro desativado: a linha fica, sem exclusão automática |
| Segurança | MS-Base, em especial MS-4 e MS-6 |
| Pendências | Membro desativado (sem pedido de exclusão) fica com nome e e-mail sem prazo. Definir prazo (sugestão: anonimizar 2 anos após a desativação) |

### OP-02. Cadastro do mercado, contatos comerciais e CRM interno

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora (relacionamento com o cliente) |
| Finalidade | Identificar o cliente, falar com ele sobre o serviço, gerir o relacionamento comercial (anotações e tarefas do CRM interno), montar o encarte e a marca da loja |
| Base legal | Art. 7º, V (contrato) para o contato do contratante. Art. 7º, IX para outros contatos indicados pelo mercado e para as anotações do CRM (**LIA-02**) |
| Titulares | Pessoas de contato dos mercados, de indústrias, de vendedores e de distribuidores |
| Dados | Nome, e-mail, telefone, e-mail do dono da conta, endereço da loja (pode ser residencial no caso de MEI), logotipo, telefone e WhatsApp da loja no encarte, anotações livres do CRM com o e-mail de quem anotou |
| Origem | O mercado ou o próprio contato |
| Compartilhamento | Nenhum, salvo o encarte público que o próprio mercado publica (com o WhatsApp da loja) |
| Transferência internacional | Não há |
| Retenção | Enquanto durar o contrato. Na exclusão da conta, nome, endereço e contatos do mercado são apagados; CNPJ, cidade e UF ficam (pessoa jurídica, ligados a notas e cobranças); anotações do CRM ficam, sem o e-mail de autoria |
| Segurança | MS-Base |
| Pendências | Texto livre do CRM pode ter nome ou telefone de pessoa e não é varrido na exclusão (pendência 2 do `lote3-del`, risco R10) |

### OP-03. Cobrança, assinatura e desistência

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Cobrar a assinatura e os adicionais, emitir cobranças pelo Asaas, conciliar pagamentos, tratar inadimplência, cancelar e estornar na desistência de 7 dias, guardar registros financeiros |
| Base legal | Art. 7º, V (contrato). Art. 7º, II (obrigação legal: guarda de documentos fiscais e contábeis, CTN arts. 173, 174 e 195, parágrafo único). Art. 7º, VI (exercício regular de direitos: cobrança e defesa, CC art. 206, § 5º, I). Art. 7º, X (proteção do crédito) para a régua de cobrança |
| Titulares | Quem paga (pessoa física ou representante da empresa) |
| Dados | Nome, CPF ou CNPJ, e-mail, plano, valores, datas, situação das cobranças, identificador do cliente no Asaas, pedido de desistência, motivo e comentário de cancelamento (texto livre). Número do cartão **não** é guardado |
| Origem | Titular, no checkout |
| Compartilhamento | Asaas |
| Transferência internacional | Não há |
| Retenção | Mantidos depois da exclusão da conta (fiscal e financeiro). **Não há rotina de expurgo.** Prazo recomendado: 5 anos depois do fim do contrato ou da última cobrança, o que vier por último |
| Segurança | MS-Base. Chave do Asaas em variável de ambiente; webhook do Asaas com verificação |
| Pendências | Definir e implementar o expurgo em 5 anos. O comentário livre de cancelamento pode ter dados pessoais (risco R10) |

### OP-04. Notas de venda do PDV e inteligência de cliente (FUSE como operadora)

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | **Operadora** do mercado (art. 39; DPA, cláusulas 2 e 3) |
| Finalidade (definida pelo mercado) | Receber, guardar e organizar as NFC-e para mostrar vendas, margens e estoque; calcular indicadores de recompra e frequência com o CPF pseudonimizado e exibição só em grupos de 5 ou mais consumidores |
| Base legal | Definida pelo mercado. Sugestão: art. 7º, II, para a guarda dos documentos fiscais; art. 7º, IX, para os indicadores de recompra (teste do mercado, modelo **LIA-M1**) |
| Titulares | Consumidores do mercado que informam CPF ou CNPJ na nota |
| Dados | CPF ou CNPJ do destinatário, data, valor e itens da compra; hash HMAC-SHA256 do CPF com sal próprio do mercado (`customer_profiles`, `market_customer_salts`); fila local do agente (`queue.db`) com o payload da nota |
| Origem | Agente Windows instalado no PDV do mercado lê o XML da NFC-e |
| Compartilhamento | Nenhum. O CPF não volta em nenhuma API, não vai para a IA e não sai do Brasil |
| Transferência internacional | Não há |
| Retenção | CPF em claro por 5 anos da emissão, depois mascarado (`***.***.***-NN`) pelo job noturno (instrução do mercado no DPA, cláusula 3.2). Perfil de recompra recalculado a cada execução, só com os últimos 365 dias. Fila local: notas enviadas apagadas em 30 dias. Exclusão da conta: CPF mascarado em todas as notas, perfis e sal apagados em 30 dias. A pedido do mercado: anonimização do CPF de um consumidor específico (tela "Pedido de cliente (LGPD)", S5) |
| Segurança | MS-Base, em especial MS-3, MS-11, pseudonimização com sal por mercado e k-anonimato (mínimo de 5) |
| Pendências | (a) Itens `PENDING`/`DEAD_LETTER` e cópias `.corrupt-*.db` da fila local não têm prazo. (b) O prazo de 5 anos se apoia na obrigação fiscal do mercado, não da FUSE (risco R5): só vale com a instrução do DPA aceita. (c) O mercado precisa avisar os consumidores no caixa (A5) |

### OP-05. NF-e de compra e conferência de mercadoria no Bipaê

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | **Operadora** do mercado para o XML e os dados de fornecedores; controladora dos dados de quem usa o app (OP-01) |
| Finalidade | Baixar ou importar a NF-e de compra, conferir a mercadoria recebida com leitura de código de barras, registrar divergências e contagens de estoque, inclusive sem internet |
| Base legal | Definida pelo mercado. Sugestão: art. 7º, V (contrato do mercado com o fornecedor) e art. 7º, II (guarda fiscal do mercado). Para quem usa o app: art. 7º, V ou IX, como na OP-01 |
| Titulares | Fornecedores pessoas físicas (produtor rural, MEI); responsável legal do mercado que consta do certificado A1 (e-CNPJ); funcionários que conferem e contam |
| Dados | XML completo da NF-e (nome, CPF, endereço e telefone do emitente quando é pessoa física); certificado A1 e senha (cifrados), que identificam o responsável pela empresa; autoria das conferências e contagens. A câmera lê o código de barras e **não** grava foto |
| Origem | Sefaz (DF-e, com o certificado do mercado), Meu Danfe (pela chave), importação de arquivo, digitação no app |
| Compartilhamento | Meu Danfe (só a chave); parceiros integrados que o mercado liga (`PartnerConfereController`), por instrução dele |
| Transferência internacional | Não há |
| Retenção | XML: enquanto a conta existir e mantido como emitido depois da exclusão (documento fiscal do mercado). Certificado A1: até o mercado remover ou até a exclusão da conta. Contagens sem internet: no aparelho, até sincronizar |
| Segurança | MS-Base, em especial MS-5 |
| Pendências | Ao fim do contrato, eliminar ou anonimizar os XML num prazo definido (S3, risco R7; sugestão: 90 dias depois da anonimização da conta, salvo instrução do mercado) |

### OP-06. Inteligência artificial: chat, Copiloto, voz, Arte e MCP

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora dos dados de quem pergunta (texto, voz, uso); operadora para os dados do mercado que entram no contexto (nomes de fornecedores e produtos) |
| Finalidade | Responder perguntas sobre os dados da loja, gerar sugestões e avisos do Copiloto, transcrever voz, gerar textos de arte, atender agentes externos pela MCP (só leitura) e registrar custo e erros |
| Base legal | Art. 7º, V (recurso pedido pelo usuário dentro do contrato). Registros de uso e auditoria da IA: art. 7º, IX (**LIA-04**) |
| Titulares | Usuários que usam a IA; fornecedores pessoas físicas cujo nome aparece em produtos ou notas |
| Dados | Pergunta em texto e áudio (**não** gravados pela FUSE); números agregados da loja; nomes de produtos e fornecedores; `ai_usage_log` (hash do contexto, tokens, erro, usuário), `ai_context_traces`, `ai_agent_runs`, `ai_shadow_decisions`. **Sem CPF de consumidor** |
| Origem | Usuário e banco do mercado |
| Compartilhamento | OpenRouter, OpenAI, DeepSeek, Deepgram; provedores BYOK quando o mercado usa chave própria |
| Transferência internacional | EUA (OpenRouter, OpenAI, Deepgram) e China (DeepSeek). Mecanismo: art. 33, IX. **CPC pendentes (A3).** Alternativa do art. 33, VIII (consentimento em destaque) para quem não contratou |
| Retenção | Na FUSE: registros de uso e traços apagados 2 anos após a criação. Pergunta e áudio não ficam. Nos provedores: conforme o contrato de cada um, com as opções de não treinar ligadas onde existem (MS-12). Decisões aprovadas, lições e resumos diários são conteúdo de negócio da loja e seguem a conta |
| Segurança | MS-Base, MS-12; prompt com regra de que texto de NF-e é dado e não ordem; ferramentas do chat e da MCP só de leitura; autonomia de pedido limitada por regras fixas (teto por ação e por dia, lista de fornecedores); o mercado pode desligar IA e voz |
| Decisão automatizada (art. 20) | Não há decisão automatizada sobre pessoa natural. O nível 3 de autonomia aprova rascunho de pedido a fornecedor (empresa), com regras definidas pelo lojista |
| Pendências | CPC (A3); conferir os termos de dados da DeepSeek (R4); NVIDIA NIM no BYOK é ambiente de prototipagem gratuito (decisão do dono, `lote3-ia` pendência 1) |

### OP-07. Avisos por WhatsApp do Copiloto

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Mandar ao lojista avisos e pedidos de aprovação do Copiloto e receber a resposta (aprovar, recusar, PARAR) |
| Base legal | Art. 7º, I (consentimento), dado na tela "Avisos no WhatsApp", com a lista do que será enviado antes da caixa de aceite. Registro do consentimento e da revogação: art. 7º, VI (prova) |
| Titulares | Dono do mercado ou quem ele indicar com o número |
| Dados | Número de WhatsApp; data, IP, número e versão do texto do aceite; data da revogação; registro das mensagens (direção, tipo, situação, data). O texto recebido **não** é gravado |
| Origem | Titular |
| Compartilhamento | Meta (WhatsApp Cloud API) |
| Transferência internacional | EUA. Mecanismo: art. 33, VIII (consentimento específico e em destaque) |
| Retenção | Mensagens: apagadas 2 anos após a criação. Registro do aceite: mantido como prova enquanto a conta existir, também depois de PARAR. Exclusão da conta: número, IP do aceite e mensagens apagados |
| Segurança | MS-Base; assinatura do webhook conferida; aprovação só pelo dono da decisão; segredo do app cifrado |
| Pendências | Definir o prazo do registro de aceite depois da revogação (sugestão: 5 anos, prescrição) |
| Fora desta operação | Os botões que abrem o WhatsApp do próprio usuário (mandar pedido a fornecedor, convidar membro) usam o app do aparelho dele. A FUSE não recebe nem guarda essas conversas |

### OP-08. E-mail transacional

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Mandar convites, nova senha, confirmações de exclusão e de pedido, avisos de cobrança e de conta |
| Base legal | Art. 7º, V (contrato); art. 7º, IX para membros da equipe (**LIA-01**) |
| Titulares | Usuários e convidados |
| Dados | Nome, e-mail, conteúdo do e-mail |
| Origem | Sistema |
| Compartilhamento | Resend |
| Transferência internacional | EUA. Art. 33, IX. CPC pendentes |
| Retenção | Na FUSE: não guarda cópia dos e-mails além da auditoria do evento. No Resend: conforme o contrato dele (conferir no painel do Resend e ajustar a retenção de logs ao mínimo) |
| Segurança | MS-Base; chave da API em variável de ambiente |
| Pendências | Durante os 30 dias de exclusão, jobs de resumo e cobrança ainda podem mandar e-mail ao dono bloqueado (pendência 5 do `lote3-del`) |

### OP-09. Auditoria, segurança e logs técnicos

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Registrar ações relevantes e acessos, detectar e investigar abuso e incidentes, provar o que aconteceu em disputa, cumprir a guarda de registros de acesso do Marco Civil |
| Base legal | Art. 7º, II (Marco Civil, art. 15: registros de acesso a aplicação por 6 meses). Art. 7º, IX (segurança e prevenção à fraude, além dos 6 meses; **LIA-03**). Art. 7º, VI (defesa em processo; prescrição de 5 anos) |
| Titulares | Todos os usuários; superadmins; usuários de indústria que acessam dados agregados |
| Dados | Ação, entidade, data, sucesso, usuário, e-mail do ator, IP, navegador (`audit_logs`, `customer_activities.actor_email`, `industry_access_log.user_email`); logs de aplicação com `userId` e `marketId`; logs do agente no PC do caixa |
| Origem | Sistema |
| Compartilhamento | Não há. Autoridades, só por ordem judicial (Marco Civil, art. 15, § 3º) |
| Transferência internacional | Não há |
| Retenção | Evento: 5 anos. IP e navegador: apagados após 12 meses. Logs de aplicação: 30 dias |
| Segurança | MS-Base; acesso à auditoria só para dono e superadmin |
| Pendências | Texto livre em `audit_logs.details` não é varrido (R10). `ai_admin_audit` não tem prazo; incluir com 5 anos |

### OP-10. Suporte, canal do encarregado e pedidos dos titulares

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora. Quando o pedido é de consumidor do mercado, operadora: encaminha ao mercado em até 2 dias úteis (DPA, cláusula 10) |
| Finalidade | Atender dúvidas e problemas, receber e responder pedidos do art. 18, receber comunicações da ANPD, acessar a conta do cliente para corrigir falhas quando ele pede |
| Base legal | Art. 7º, V (suporte do contrato). Art. 7º, II (atender o art. 18 e o art. 41 da LGPD). Art. 7º, VI (prova do atendimento) |
| Titulares | Usuários, consumidores dos mercados, fornecedores, qualquer pessoa que escreva ao canal |
| Dados | Nome, e-mail, conteúdo da mensagem e anexos, dados de verificação de identidade, dados da conta consultados pelo superadmin |
| Origem | Titular |
| Compartilhamento | Google (Gmail), onde a caixa está; o mercado, quando o pedido é dele |
| Transferência internacional | Google (EUA e outros). Art. 33, IX. **Não declarado na política** |
| Retenção | Não há prazo hoje. Recomendado: pedidos de titulares e comunicações da ANPD, 5 anos depois da resposta; suporte comum, 2 anos |
| Segurança | MS-Base; 2FA na conta Google (confirmar); acesso de superadmin passa pela RLS com `app.is_admin` e fica na auditoria |
| Pendências | Caixa monitorada, controle de prazo de 15 dias e modelo de resposta (A8); e-mail de domínio próprio (A4); declarar o Google como operador ou trocar de provedor |

### OP-11. Exclusão de conta

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora dos dados da conta; operadora quando a exclusão alcança dados do mercado (CPF nas notas, perfis, XML) |
| Finalidade | Atender o pedido de exclusão (art. 18, VI) no painel e no Bipaê, com 30 dias para desistir, e anonimizar depois disso |
| Base legal | Art. 7º, II (cumprir o art. 18 da LGPD e a exigência da Google Play). Registro do pedido: art. 7º, VI (prova) |
| Titulares | Usuários que pedem a exclusão; consumidores e contatos do mercado, quando o dono sozinho exclui a loja |
| Dados | Pedido (usuário, data, data agendada, situação, escopo), conferência de senha, e-mail de confirmação |
| Origem | Titular |
| Compartilhamento | Asaas (cancelamento da assinatura); Resend (confirmação) |
| Transferência internacional | EUA (Resend). Art. 33, IX |
| Retenção | Conta bloqueada na hora; anonimização em 30 dias (nome "Conta excluída", e-mail `deleted+<id>@invalid`, senha aleatória, 2FA apagado). Ficam os registros fiscais, financeiros e de segurança pelo prazo deles e as notas com CPF mascarado. Dados apagados saem das cópias de segurança no rodízio (14 dias no diário; ciclo semanal da Hostinger) |
| Segurança | MS-Base; exige senha; job idempotente e com trava de linha |
| Pendências | (a) Prazo do registro do pedido de exclusão (sugestão: 5 anos). (b) Texto livre não varrido. (c) Conferir quanto tempo o backup semanal da Hostinger guarda, porque a política fala em "até 30 dias". (d) Teste ponta a ponta com Postgres real (pendência 1 do `lote3-del`) |

### OP-12. Exportação de dados ("Baixar meus dados" e exportação do mercado)

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora na exportação do usuário; operadora na exportação dos dados do mercado |
| Finalidade | Atender acesso e portabilidade (art. 18, II e V) e devolver os dados do mercado ao fim do contrato |
| Base legal | Art. 7º, II (art. 18 e 19 da LGPD). Exportação do mercado: art. 7º, V e instrução do controlador |
| Titulares | O próprio usuário; titulares contidos nos dados do mercado |
| Dados | Perfil, 2FA ligado ou não, convites, aceites legais, pedidos de exclusão, consentimento e mensagens do WhatsApp (dono), auditoria do próprio usuário (até 5.000 linhas, com IP e navegador), cadastro da loja (dono). Senhas, hashes, tokens e segredos são removidos pelo filtro final |
| Origem | Banco |
| Compartilhamento | Nenhum; o arquivo vai para o titular |
| Transferência internacional | Não há |
| Retenção | O arquivo não fica no servidor. Fica só o evento `PERSONAL_DATA_EXPORT` na auditoria (OP-09). Limite de 1 exportação a cada 10 minutos |
| Segurança | MS-Base; download com `Cache-Control: no-store`; sessão autenticada |
| Pendências | Download no Bipaê Android precisa de teste no aparelho (`lote4-export`) |

### OP-13. Aceite dos documentos legais

| Campo | Conteúdo |
|---|---|
| Papel da FUSE | Controladora |
| Finalidade | Provar quem aceitou os Termos, a Política e o DPA, em qual versão e quando |
| Base legal | Art. 7º, V (formação do contrato) e art. 7º, VI (prova) |
| Titulares | Donos, gerentes e administradores dos mercados |
| Dados | Usuário, mercado, documento, versão, data e hora, IP, navegador (`legal_acceptances`) |
| Origem | Titular, no cadastro ou na tela de novo aceite |
| Compartilhamento | Não há |
| Transferência internacional | Não há |
| Retenção | Recomendado pelo DPA: durante o contrato e mais 5 anos. **Não há rotina de expurgo implementada** |
| Segurança | MS-Base; tabela só de inserção para o papel da aplicação |
| Pendências | Implementar o expurgo; conferir se a exclusão de conta deve manter estas linhas (deve, como prova, ligadas ao usuário anonimizado) |

### OP-14. Marketing

**Não há operação de marketing.** O código não tem lista de e-mails promocionais, newsletter, captação de leads, cookies de publicidade nem rastreadores de terceiros (conferido no front e citado na política). A página inicial só oferece contato por e-mail.

Se o dono quiser começar (newsletter, remarketing, pixel de anúncios, mensagem promocional por WhatsApp), antes de ligar é preciso: definir a base legal (consentimento para quem não é cliente; legítimo interesse com LIA e opção de sair para clientes), incluir uma linha neste registro, atualizar a política e, se houver pixel ou cookie de terceiro, um aviso de cookies.

### Operações sem dados pessoais (registradas para mostrar que foram avaliadas)

- **Agregados de sell-out para indústrias** (`mf_sellout_*`): sem coluna de loja ou de cliente, com mínimo de lojas por recorte. Dado de empresa, não de pessoa.
- **Coletores de catálogo** (`scripts/catalog`): produto, preço e imagem de lojas públicas. Nenhum dado pessoal encontrado.

---

## 5. Testes de legítimo interesse (LIA)

Método: (1) finalidade legítima, (2) necessidade, (3) balanceamento com as expectativas e os direitos do titular, (4) salvaguardas (LGPD art. 10, §§ 1º a 3º).

### 5.1 LIAs da FUSE (controladora)

#### LIA-01. Contas e e-mails de membros da equipe convidados pelo mercado (OP-01 e OP-08)

| Etapa | Análise |
|---|---|
| Finalidade | Dar acesso individual e seguro ao serviço para quem o cliente indicou, com recuperação de senha e avisos da conta. Interesse legítimo da FUSE (prestar o serviço contratado) e do mercado (art. 10, I e II) |
| Necessidade | Nome e e-mail são o mínimo para login individual e rastreável. Conta compartilhada seria menos segura e impediria a auditoria por pessoa |
| Balanceamento | O funcionário espera ter login para usar a ferramenta do trabalho. Dados de baixo risco. O contrato é entre a FUSE e o mercado, não com o funcionário, por isso o art. 7º, V não cabe com segurança |
| Salvaguardas | Política de privacidade com o uso; acesso só do próprio usuário e do dono; exclusão no app; exportação; tokens e convites apagados em 90 dias |
| Conclusão | **Favorável** |

#### LIA-02. Contatos comerciais e anotações do CRM interno (OP-02)

| Etapa | Análise |
|---|---|
| Finalidade | Manter o relacionamento com o cliente (atendimento, renovação, suporte comercial) |
| Necessidade | Nome, e-mail e telefone de contato e anotações sobre conversas. Não há necessidade de dados pessoais além do contato profissional |
| Balanceamento | Contato profissional de empresa cliente espera ser procurado sobre o serviço. Risco baixo. O risco é o texto livre conter informação pessoal desnecessária |
| Salvaguardas | Orientação interna: anotar só o que for do negócio; apagar contatos na exclusão da conta; não usar para marketing sem nova avaliação |
| Conclusão | **Favorável**, com a orientação sobre texto livre |

#### LIA-03. Auditoria, IP e navegador além do mínimo do Marco Civil (OP-01 e OP-09)

| Etapa | Análise |
|---|---|
| Finalidade | Segurança da conta e do sistema, prevenção à fraude, investigação de incidentes, defesa em processo (art. 10, II; art. 46) |
| Necessidade | O evento (quem fez o quê e quando) é necessário pelo prazo de prescrição (5 anos). O IP e o navegador servem para investigar, mas perdem utilidade com o tempo; por isso saem em 12 meses (o Marco Civil exige 6) |
| Balanceamento | Usuário de ferramenta empresarial espera registro de segurança. Não há uso para perfil nem para marketing. Risco baixo a médio |
| Salvaguardas | IP do proxy confiável; IP e navegador apagados em 12 meses; evento apagado em 5 anos; acesso restrito; auditoria entra no "Baixar meus dados" |
| Conclusão | **Favorável** |

#### LIA-04. Registros de uso da IA (OP-06)

| Etapa | Análise |
|---|---|
| Finalidade | Controlar custo, limite do plano e erros, e revisar avisos que a IA decidiu não mandar |
| Necessidade | Guarda-se hash do contexto, tokens, erro e usuário. A pergunta não é guardada |
| Balanceamento | Usuário espera controle de uso de um recurso pago. Risco baixo |
| Salvaguardas | Sem texto da pergunta; apagado em 2 anos; acesso só administrativo |
| Conclusão | **Favorável** |

### 5.2 Modelo para o mercado (controlador)

#### LIA-M1. Uso do CPF da NFC-e para indicadores de recompra (OP-04)

Este teste é do **mercado**, não da FUSE. A FUSE entrega o modelo como parte do kit do mercado (A5). O mercado deve preencher, assinar e guardar.

| Etapa | Análise sugerida |
|---|---|
| Finalidade | Conhecer o comportamento de compra (recompra, frequência) para planejar estoque, sortimento e atendimento. Interesse legítimo do mercado (art. 10, I) |
| Compatibilidade | O consumidor informa o CPF para fins fiscais e de programas de nota. O uso para estatística de compra na mesma loja é finalidade secundária. É compatível se for agregado, sem contato com o consumidor e com aviso (art. 6º, I e II) |
| Necessidade | Só o hash com sal da loja entra no cálculo; a tela mostra grupos de 5 ou mais; janela de 365 dias. O CPF em claro fica só pela guarda fiscal |
| Balanceamento | Expectativa razoável se houver aviso no caixa. Sem decisão sobre o consumidor, sem marketing direto, sem envio a terceiros. Risco médio por causa do volume |
| Salvaguardas | Aviso no caixa e na política do mercado; pseudonimização; k-anonimato; opção de o consumidor pedir anonimização (tela S5); máscara do CPF em 5 anos |
| Conclusão | Favorável **somente** com o aviso aos consumidores. Sem aviso, o mercado deve suspender os indicadores de recompra |

---

## 6. Assinaturas

Local e data: Guarapuava/PR, ____/____/______

_____________________________________
FUSE AGENCIA LTDA, por Luiz Fernando Martins Oliveira, sócio administrador

_____________________________________
Luiz Fernando Martins Oliveira, encarregado

## 7. Histórico de revisões

| Versão | Data | O que mudou | Quem |
|---|---|---|---|
| 2026-10-22 | 22/10/2026 | Minuta inicial | Assistente de IA, para revisão |

## 8. Fontes

- ANPD, modelo de registro simplificado para agentes de pequeno porte: https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-divulga-modelo-de-registro-simplificado-de-operacoes-com-dados-pessoais-para-agentes-de-tratamento-de-pequeno-porte-atpp
- Resolução CD/ANPD 2/2022: https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022
- LGPD arts. 7º, 10, 33, 37 e 39; Marco Civil art. 15; Res. CD/ANPD 19/2024 (citadas no `PARECER_LGPD.md`, seção 0)
