# Plano de resposta a incidentes de segurança com dados pessoais

**Agente de tratamento:** FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, Guarapuava/PR (microempresa)
**Serviços:** painel MercadoFlow, app Bipaê e agente Windows do PDV
**Normas:** LGPD arts. 46, 48 e 50; Resolução CD/ANPD 15/2024 (Regulamento de Comunicação de Incidente de Segurança); Termos de uso e DPA do MercadoFlow (cláusula 11)
**Versão:** 2026-10-22 (minuta) · **Revisão:** depois de cada incidente relevante e pelo menos uma vez por ano

> **Aviso:** este plano foi preparado por assistente de IA com método de advocacia e não substitui a revisão de advogado inscrito na OAB. Antes de assinar, peça a um advogado que o revise.

---

## 1. Objetivo e alcance

Este plano diz quem faz o quê, em que prazo e com quais textos quando houver suspeita de incidente com dados pessoais tratados pela FUSE. Vale para o servidor, o banco, os backups, as integrações, os computadores e contas de quem administra o sistema e o agente instalado nos PDVs.

**Incidente de segurança** é qualquer evento adverso confirmado que viole a confidencialidade, a integridade, a disponibilidade ou a autenticidade de dados pessoais (definição da Res. 15/2024). Exemplos: vazamento do banco ou de um backup, acesso indevido a uma conta, perda de dados sem backup, um mercado vendo dados de outro, chave de integração exposta.

**Prazos simples.** A FUSE é microempresa e, pela Res. 15/2024 (art. 6º, § 8º, e art. 9º, § 6º), teria prazo em dobro. O parecer (seção 1) recomenda **não contar com isso**, porque o tratamento pode ser considerado de alto risco. Este plano usa os prazos simples.

## 2. Estrutura real que este plano considera

| Elemento | Situação | Por que importa num incidente |
|---|---|---|
| VPS única na Hostinger (Brasil) | Todos os serviços num só servidor, que também roda outras aplicações | Um comprometimento do servidor alcança tudo, inclusive outros sistemas no mesmo host |
| Docker | Backend, frontend, jobs, coletores e PostgreSQL em contêineres | Dá para isolar um contêiner sem derrubar os outros; `docker inspect` mostra variáveis de ambiente (segredos) para quem é root |
| PostgreSQL com RLS | Isolamento por mercado; superadmin e jobs com acesso amplo | Falha de RLS = um mercado vê dados de outro. Credencial de superadmin vazada = acesso a todos os mercados |
| Backup diário | `pg_dump` às noites, 14 dias, na **mesma VPS** (`/root/mercadoflow-web/backups/daily`), sem cifragem; dumps do deploy na mesma pasta-mãe | Quem toma o servidor leva também os backups. Ransomware pode cifrar o banco e os backups juntos |
| Backup semanal da Hostinger | Fora do controle direto da FUSE | Última linha de recuperação. Pode ter até 7 dias de defasagem |
| Logs | Aplicação em JSON por 30 dias; auditoria no banco (evento 5 anos, IP 12 meses) | Logs somem em 30 dias: num incidente, copiar **no primeiro dia** |
| Agente do PDV | Fila local `queue.db` com CPF nos computadores dos mercados | Incidente no PC do caixa é, em regra, do mercado; a FUSE apoia |
| Segredos | Variáveis de ambiente na VPS e secrets no GitHub (JWT, banco, `AI_ENCRYPTION_KEY`, Asaas, Resend, OpenRouter, DeepSeek, Deepgram, WhatsApp, superadmin) | Vazamento exige troca em ordem certa (seção 6.3) |

## 3. Papéis

A FUSE é pequena e hoje uma só pessoa acumula vários papéis. O plano deixa os papéis separados para que fique claro o que cada um decide e para que outra pessoa possa assumir.

| Papel | Quem | O que faz |
|---|---|---|
| Coordenador do incidente | Encarregado: Luiz Fernando Martins Oliveira (fuseagencia10@gmail.com, [TELEFONE]) | Abre o registro, classifica o risco, decide e assina as comunicações à ANPD, aos titulares e aos mercados |
| Substituto do coordenador | [NOME DO SUBSTITUTO], [E-MAIL], [TELEFONE] | Assume quando o encarregado estiver ausente ou impedido (Res. 18/2024, art. 4º) |
| Responsável técnico | [NOME] (hoje, o próprio sócio administrador; indicar um desenvolvedor ou prestador de confiança como reserva) | Contém, investiga, preserva evidências, restaura e corrige |
| Decisor da empresa | Sócio administrador | Aprova gastos, contratação de perícia, comunicação pública |
| Apoio jurídico | [ADVOGADO(A), OAB/UF nº, CONTATO] | Revisa as comunicações e orienta sobre responsabilidade |
| Contatos externos | Suporte Hostinger: [CANAL]; Asaas: [CANAL]; Resend, OpenRouter, OpenAI, DeepSeek, Deepgram, Meta: canais de segurança de cada um; CERT.br (cert@cert.br) para incidentes de rede | Apoio técnico e avisos de incidente do lado deles |

**Quando todos os papéis são a mesma pessoa:** registrar as decisões por escrito no registro do incidente (seção 8), com hora. Isso substitui a separação de funções que a empresa ainda não tem.

## 4. Como detectar

| Fonte | O que observar | Quem olha e quando |
|---|---|---|
| Caixa do encarregado e do suporte | Aviso de usuário, mercado, pesquisador, provedor ou ANPD | Diariamente |
| Auditoria (`audit_logs`) | Picos de login com falha, acessos de superadmin fora do normal, muitas exportações (`PERSONAL_DATA_EXPORT`), anonimizações em massa (`CONSUMER_ANONYMIZATION`), mudanças de papel e de titularidade | Semanalmente e sempre que houver alerta |
| Logs de aplicação | Erros 401/403 em série, 429 do limitador, requisições lentas acima de 800 ms em rotas de exportação ou listagem, erros de RLS, consultas incomuns | Semanalmente |
| Backup diário (cron) | "ERRO: pg_dump falhou", "dump gerado não passou no pg_restore -l", "contêiner fora do ar" | Diariamente (o ideal é um alerta por e-mail) |
| Servidor | Processos e contêineres desconhecidos, uso de CPU ou disco anormal, logins SSH estranhos (`last`, `/var/log/auth.log`), arquivos alterados em `/root/mercadoflow-web` | Semanalmente |
| Hostinger | Avisos de abuso, de malware ou de acesso ao painel | Quando chegar |
| GitHub | Alertas de segredo exposto, acessos e workflows desconhecidos | Quando chegar |
| Provedores | Comunicados de incidente do Asaas, Resend, provedores de IA, Meta, Google | Quando chegar |
| Mercados | Relato de dados estranhos no painel, de PC do caixa invadido ou roubado | Quando chegar |

**Regra:** qualquer pessoa da FUSE ou prestador que suspeitar de incidente avisa o coordenador **na hora**, pelo telefone e por e-mail. Não se investiga sozinho antes de avisar.

## 5. Como classificar

### 5.1 Perguntas em ordem

1. **É incidente?** Houve violação confirmada de confidencialidade, integridade, disponibilidade ou autenticidade? Se for só suspeita, investigar e registrar mesmo assim.
2. **Envolve dados pessoais?** Se não, segue como incidente técnico, sem comunicação à ANPD.
3. **De quem são os dados?**
   - Dados da conta, cobrança, WhatsApp, auditoria, suporte: a FUSE é **controladora**. Ela comunica a ANPD e os titulares.
   - CPF de consumidores, XML de compra e contatos de fornecedores: o **mercado** é controlador e a FUSE é **operadora**. A FUSE avisa o mercado em até 48 horas e o ajuda. Quem comunica a ANPD e os consumidores é o mercado.
   - Um vazamento do banco inteiro atinge os dois grupos: a FUSE comunica a parte dela e avisa todos os mercados atingidos.
4. **Há risco ou dano relevante?** (Res. 15/2024, art. 5º) Sim, quando o incidente **pode afetar significativamente** interesses e direitos fundamentais dos titulares **e** envolve pelo menos um destes critérios:
   - dados sensíveis;
   - dados de crianças, adolescentes ou idosos;
   - dados financeiros;
   - dados de autenticação em sistemas;
   - dados protegidos por sigilo legal, judicial ou profissional;
   - dados em larga escala.

   "Afetar significativamente" inclui impedir o uso de um serviço ou o exercício de direitos e causar dano material ou moral (discriminação, fraude financeira, roubo de identidade). Larga escala considera número de titulares, volume, duração, frequência e extensão geográfica.

### 5.2 Exemplos aplicados ao MercadoFlow

| Cenário | Dados | Critério do art. 5º | Classificação provável |
|---|---|---|---|
| Dump do banco ou backup copiado por terceiro | CPF de consumidores de vários mercados, e-mails, hashes de senha, segredos 2FA cifrados, dados de cobrança | Larga escala; autenticação; financeiro | **Relevante.** ANPD e titulares em 3 dias úteis; mercados em 48 h |
| Credencial de superadmin ou chave mestra exposta, com sinal de uso | Acesso a todos os mercados | Autenticação; larga escala | **Relevante** se houve acesso; se não houve uso comprovado, registrar e avaliar |
| Falha de RLS: um mercado vê notas de outro | CPF de consumidores | Larga escala (conforme o volume) | Em regra **relevante**; avisar o mercado atingido em 48 h |
| Conta de um usuário invadida por senha fraca | Dados daquela loja | Autenticação | Avaliar caso a caso; em geral **relevante só para aquele mercado** |
| Dados do Asaas vazados do lado do Asaas | Nome, CPF ou CNPJ, e-mail de quem paga | Financeiro | Asaas comunica a FUSE; a FUSE avalia e comunica como controladora |
| E-mail de convite enviado ao endereço errado | Nome e e-mail | Nenhum | **Não relevante**; só registrar |
| VPS fora do ar por horas, restaurada sem perda | Nenhum dado exposto | Nenhum | **Não relevante**; registrar |
| Ransomware cifra o banco e os backups locais; restauração pelo backup semanal com perda de dias | Integridade e disponibilidade de notas e contas | Larga escala | **Relevante** se a perda impedir o uso ou o exercício de direitos |
| PC do caixa roubado com `queue.db` | CPF da fila daquela loja | Depende do volume | Incidente do **mercado**; a FUSE revoga a chave do agente e apoia |
| Provedor de IA anuncia vazamento de entradas | Perguntas e números da loja, sem CPF | Em regra nenhum | Avaliar; em regra registrar e avisar os mercados por transparência |

Na dúvida entre relevante e não relevante, **comunicar**. A comunicação preliminar pode ser completada depois.

## 6. Passo a passo e prazos

**T0** = momento em que a FUSE fica sabendo que o incidente afetou dados pessoais (Res. 15/2024, art. 6º, § 1º). Anotar data e hora no registro.

| Quando | O quê | Responsável |
|---|---|---|
| T0 + 1 h | Abrir o registro (seção 8). Avisar o coordenador e o técnico | Quem detectou |
| T0 + 4 h | Conter (seção 6.2) e preservar evidências (seção 6.1) | Técnico |
| T0 + 24 h | Primeira avaliação: dados, titulares, papel, risco (seção 5) | Coordenador |
| **Até 48 h depois de confirmar** | **Aviso aos mercados atingidos** quando a FUSE é operadora (DPA, cláusula 11.1; Termos), mesmo sem todas as informações (modelo 10.3) | Coordenador |
| **Até 3 dias úteis de T0** | **Comunicação à ANPD** (modelo 10.1) e **aos titulares** (modelo 10.2), quando a FUSE é controladora e há risco relevante | Coordenador |
| Até 20 dias úteis da comunicação | Completar as informações à ANPD, de forma fundamentada (art. 6º, § 3º), por peticionamento intercorrente | Coordenador |
| Até 3 dias úteis depois do fim do prazo dos titulares | Juntar ao processo da ANPD a declaração de que os titulares foram avisados e por quais meios (art. 9º, § 4º) | Coordenador |
| Até 30 dias do encerramento | Lições aprendidas (seção 11) | Coordenador e técnico |
| Sempre | Registrar, inclusive incidente não comunicado, e guardar por 5 anos (art. 10) | Coordenador |

### 6.1 Preservar evidências (antes de limpar ou restaurar)

1. Pedir à Hostinger, ou fazer pelo painel, um **snapshot da VPS** antes de mexer.
2. Copiar para fora do servidor, com hash SHA-256 de cada arquivo: `logs/application.json*`, `docker logs` de cada contêiner do MercadoFlow, `/var/log/auth.log`, `last`, `crontab -l`, `/etc/cron.d/`, lista de contêineres e imagens (`docker ps -a`, `docker images`), e uma exportação da `audit_logs` do período.
3. Anotar tudo o que for feito, com hora, no registro.
4. Não apagar contas, arquivos ou contêineres suspeitos antes da cópia.

### 6.2 Conter

| Situação | Medida |
|---|---|
| Invasão do servidor | Bloquear acesso externo (firewall da Hostinger) mantendo o seu IP; trocar a senha root e as chaves SSH; colocar o painel em manutenção se o atacante ainda tiver acesso |
| Conta de usuário invadida | Desativar o usuário; as sessões caem pela troca de credenciais; exigir nova senha e 2FA |
| Superadmin comprometido | Trocar a senha, revogar sessões, revisar a auditoria do superadmin |
| Falha de RLS ou de permissão | Tirar a rota do ar (deploy de correção ou bloqueio no nginx) |
| Agente do PDV comprometido ou PC roubado | Desativar a chave do agente (`agent_api_keys`) daquela loja |
| Chave de provedor exposta | Revogar no painel do provedor e trocar na VPS e no GitHub |

### 6.3 Ordem de troca de segredos quando o servidor foi comprometido

1. Acesso ao servidor (root, SSH) e ao painel da Hostinger, com 2FA.
2. GitHub (tokens, secrets do repositório, chaves de deploy).
3. Senhas do PostgreSQL.
4. Segredo do JWT (derruba todas as sessões, o que é desejado).
5. Credencial de superadmin e conta de serviço dos coletores.
6. Chaves do Asaas, Resend, OpenRouter, DeepSeek, OpenAI, Deepgram e do app WhatsApp.
7. `AI_ENCRYPTION_KEY`: **não trocar sem antes recifrar** as chaves BYOK, o segredo do WhatsApp e os certificados A1, porque a troca direta deixa esses dados ilegíveis. Se a chave vazou junto com o banco, considerar comprometidos os certificados A1 e as chaves BYOK: avisar os mercados para revogar o certificado na certificadora e trocar as chaves nos provedores.

### 6.4 Erradicar e recuperar

1. Achar a causa e corrigir antes de voltar ao ar.
2. Se precisar restaurar: escolher o backup mais recente **anterior** ao comprometimento; conferir com `pg_restore -l`; restaurar num contêiner separado e verificar antes de trocar.
3. Se os backups locais também foram atingidos, usar o backup semanal da Hostinger e anotar a janela de dados perdida. A perda de integridade ou disponibilidade também entra na avaliação de risco.
4. Depois de restaurar, rodar de novo a retenção e a exclusão de contas (dados apagados entre o backup e a restauração podem voltar).
5. Vigiar os logs e a auditoria com mais atenção por 30 dias.

## 7. Quem comunica o quê

| Destinatário | Quando | Como | Base |
|---|---|---|---|
| ANPD | FUSE controladora e risco relevante; até 3 dias úteis de T0 | Peticionamento eletrônico no SEI!ANPD, tipo de processo "ANPD – Comunicados de Incidentes à Agência Nacional de Proteção de Dados", formulário preliminar ou completo. Feito pelo encarregado ou por representante com procuração, **juntando o ato de nomeação do encarregado** como prova do vínculo (art. 6º, §§ 5º e 6º) | Res. 15/2024, art. 6º |
| Titulares | FUSE controladora e risco relevante; até 3 dias úteis de T0 | Direto e individual por e-mail aos usuários; se não der para identificar ou alcançar, aviso no site, no painel e no app por pelo menos 3 meses (art. 9º, §§ 2º e 3º) | Res. 15/2024, art. 9º |
| Mercados atingidos | FUSE operadora; até 48 h depois de confirmar | E-mail ao dono e ao contato de privacidade do mercado, mais aviso no painel | DPA, cláusula 11; Termos |
| Consumidores dos mercados | Responsabilidade do mercado | A FUSE não tem contato deles (só o CPF). Oferecer ao mercado texto pronto de aviso para caixa e site (modelo 10.4) | Res. 15/2024, art. 9º, § 3º |
| Polícia e CERT.br | Crime (invasão, extorsão) | Boletim de ocorrência (delegacia de crimes cibernéticos do PR) e notificação ao CERT.br | Lei 12.737/2012 |
| Google Play | Se o incidente afetar o Bipaê e a política da loja exigir | Console da Play | Política da Google Play |

A FUSE **não** comunica a ANPD nem os consumidores em nome do mercado sem autorização dele (DPA, cláusula 11.3).

## 8. Registro de incidentes (guardar por 5 anos)

Todo incidente, **comunicado ou não**, entra no registro, que fica guardado por pelo menos 5 anos contados da data do registro (Res. 15/2024, art. 10). Pode ser uma planilha com uma linha por incidente e uma pasta por incidente com as evidências e as comunicações. Guardar fora da VPS (por exemplo, numa pasta do Drive com 2FA e acesso só do encarregado e do substituto).

| Campo (art. 10, § 1º, e controles internos) | Preenchimento |
|---|---|
| Número | INC-AAAA-NN |
| Data e hora de conhecimento (T0) | |
| Data e hora estimada da ocorrência | |
| Quem detectou e como | |
| Descrição das circunstâncias | |
| Natureza e categoria dos dados afetados | |
| Papel da FUSE (controladora, operadora ou os dois) e mercados atingidos | |
| Número de titulares afetados (com crianças, adolescentes e idosos à parte, se houver) | |
| Avaliação de risco e possíveis danos (critérios do art. 5º) | |
| Medidas de correção e mitigação, com datas | |
| Comunicação à ANPD: data, número do processo SEI, conteúdo | |
| Comunicação aos titulares: data, meios, conteúdo | |
| Aviso aos mercados: data, hora, conteúdo | |
| Motivo de não comunicar, quando for o caso | |
| Encerramento e lições aprendidas | |

## 9. Medidas preventivas ligadas a este plano

| # | Medida | Prioridade |
|---|---|---|
| P1 | Cópia do backup diário **fora da VPS**, cifrada (por exemplo, `age` ou `gpg` antes do envio), em armazenamento no Brasil ou com CPC | Alta |
| P2 | Teste de restauração a cada 3 meses, com registro do tempo e do resultado | Alta |
| P3 | Alerta automático por e-mail quando o backup diário falhar | Alta |
| P4 | Conferir quanto tempo o backup semanal da Hostinger guarda e ajustar a política ("até 30 dias") se for diferente | Média |
| P5 | 2FA obrigatório para superadmin e para o painel da Hostinger, GitHub, Asaas, Google e provedores | Alta |
| P6 | Separar a VPS do MercadoFlow das outras aplicações, ou garantir que nenhuma delas tenha acesso ao Docker e aos arquivos do MercadoFlow | Média |
| P7 | Assinatura de código obrigatória no instalador do agente | Média |
| P8 | Exercício simulado (mesa) uma vez por ano, com um dos cenários da seção 5.2 | Média |

## 10. Modelos de comunicação

### 10.1 Comunicação à ANPD (conteúdo do art. 6º, § 2º, para o formulário do SEI!ANPD)

> **Assunto:** Comunicação [preliminar/completa] de incidente de segurança – FUSE AGENCIA LTDA
>
> 1. **Controlador:** FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, Guarapuava/PR. [Não declara a condição de agente de pequeno porte / Declara a condição de agente de pequeno porte, sem usar o prazo em dobro.]
> 2. **Encarregado:** Luiz Fernando Martins Oliveira, [e-mail], [telefone]. Ato de nomeação anexo.
> 3. **Operadores envolvidos:** [Hostinger / Asaas / Resend / outro, ou "nenhum"].
> 4. **Descrição do incidente e causa principal:** [o que aconteceu, como foi descoberto, causa conhecida ou provável].
> 5. **Datas:** ocorrência em [data e hora, ou estimativa]; conhecimento em [data e hora].
> 6. **Natureza e categoria dos dados afetados:** [ex.: nome e e-mail de usuários; hash de senha; CPF de consumidores informado em notas fiscais].
> 7. **Titulares afetados:** [número] (crianças e adolescentes: [n]; idosos: [n ou "não identificável"]). Total de titulares nas atividades afetadas: [número].
> 8. **Medidas de segurança antes do incidente:** [ex.: TLS, isolamento por linha no banco, hash de senha, cifragem AES-256-GCM, 2FA, auditoria].
> 9. **Medidas depois do incidente:** [contenção, troca de credenciais, correção, restauração].
> 10. **Riscos e possíveis impactos aos titulares:** [ex.: tentativa de phishing com e-mail; uso indevido de CPF].
> 11. **Medidas para reverter ou mitigar os efeitos:** [ex.: troca obrigatória de senha; aviso para desconfiar de e-mails].
> 12. **Motivo da demora, se a comunicação passou de 3 dias úteis:** [ou "não se aplica"].
>
> As informações serão completadas em até 20 dias úteis, se necessário.
> Guarapuava/PR, [data]. [Nome], encarregado.

### 10.2 Comunicação aos titulares (FUSE controladora; art. 9º, linguagem simples)

> **Assunto:** Aviso importante sobre seus dados no MercadoFlow
>
> Olá, [nome].
>
> Em [data], descobrimos que [descrição simples: ex.: uma pessoa sem autorização acessou uma cópia do banco de dados do MercadoFlow].
>
> **Quais dados seus foram atingidos:** [ex.: nome, e-mail e a senha guardada com criptografia de mão única]. [Dados que não foram atingidos, se ajudar: ex.: não guardamos número de cartão.]
>
> **O que isso pode causar:** [ex.: alguém pode tentar entrar na sua conta ou mandar e-mails falsos em nosso nome].
>
> **O que já fizemos:** [ex.: bloqueamos o acesso, corrigimos a falha, derrubamos todas as sessões e avisamos a Agência Nacional de Proteção de Dados].
>
> **O que recomendamos que você faça:**
> - troque sua senha no próximo acesso e ligue a verificação em duas etapas;
> - se usa a mesma senha em outro site, troque lá também;
> - desconfie de e-mails ou mensagens pedindo senha ou pagamento; nós não pedimos.
>
> [Se houve atraso: Este aviso saiu depois de 3 dias úteis porque (motivo).]
>
> Dúvidas: [Nome do encarregado], encarregado de dados, [e-mail].
> FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15.

### 10.3 Aviso ao mercado (FUSE operadora; até 48 h; DPA, cláusula 11)

> **Assunto:** [URGENTE] Incidente de segurança que afeta dados do seu mercado no MercadoFlow
>
> Prezado(a) [nome do responsável], do [mercado], CNPJ [nº].
>
> Como operadora dos dados do seu mercado no MercadoFlow, informamos um incidente de segurança, conforme a cláusula 11 do Acordo de Tratamento de Dados. As informações abaixo são as disponíveis agora; mandaremos atualizações assim que houver novidades.
>
> - **O que aconteceu:** [descrição].
> - **Quando:** ocorrência em [data/hora ou estimativa]; confirmado por nós em [data/hora].
> - **Dados do seu mercado atingidos:** [ex.: CPF informado nas notas de venda entre (datas); XML de notas de compra].
> - **Quantidade aproximada:** [n] notas, [n] CPF distintos.
> - **Riscos prováveis:** [descrição].
> - **O que já fizemos:** [medidas].
> - **O que ainda vamos fazer:** [medidas e datas].
>
> **O que cabe ao seu mercado, como controlador:** avaliar se o incidente pode causar risco ou dano relevante aos consumidores e, se sim, comunicar a ANPD e os titulares em até 3 dias úteis contados de quando o mercado soube (Resolução CD/ANPD nº 15/2024). Mandamos em anexo um texto de aviso aos consumidores que pode ser usado no caixa e no site, e estamos à disposição para preencher o formulário da ANPD com vocês.
>
> Contato: [Nome], encarregado da FUSE, [e-mail], [telefone].

### 10.4 Texto de aviso aos consumidores, para o mercado usar (aviso público)

> **Aviso sobre dados de clientes**
>
> O [mercado] usa um sistema contratado para guardar e analisar as notas fiscais. Em [data], esse sistema sofreu um incidente de segurança que pode ter exposto o **CPF informado na nota fiscal** de compras feitas entre [datas]. Nome, endereço e telefone não estão nesses registros.
>
> Já tomamos estas providências: [medidas].
>
> Recomendamos desconfiar de contatos que usem seu CPF para pedir dados ou pagamentos.
>
> Dúvidas: [contato do mercado].

Manter publicado por pelo menos 3 meses quando não for possível avisar cada pessoa (Res. 15/2024, art. 9º, § 3º).

## 11. Lições aprendidas

Até 30 dias depois de encerrar o incidente, responder e guardar junto ao registro:

1. Linha do tempo: quando aconteceu, quando foi detectado, quando foi contido. Quanto tempo passou entre cada etapa?
2. Causa raiz (técnica e de processo).
3. O que funcionou neste plano e o que atrapalhou?
4. Os prazos de 48 h e de 3 dias úteis foram cumpridos? Se não, por quê?
5. Que medida teria evitado ou reduzido o incidente?
6. Ações corretivas, com responsável e prazo.
7. O que muda neste plano, no registro de operações ou na política de privacidade?

## 12. Aprovação

Local e data: Guarapuava/PR, ____/____/______

_____________________________________
FUSE AGENCIA LTDA, por Luiz Fernando Martins Oliveira, sócio administrador

_____________________________________
Luiz Fernando Martins Oliveira, encarregado

## 13. Fontes

- Resolução CD/ANPD 15/2024 (arts. 3º, 5º, 6º, 9º e 10): https://bibliotecadigital.mj.gov.br/bitstream/1/12879/2/RES_ANPD_2024_15.html
- ANPD, como comunicar incidente (SEI!ANPD, formulário, peticionamento intercorrente): https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis
- Resolução CD/ANPD 18/2024, art. 4º (substituto do encarregado): DOU de 17/07/2024
- LGPD arts. 46, 48 e 50; DPA do MercadoFlow, cláusula 11
