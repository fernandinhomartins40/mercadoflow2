# Parecer: proteção de dados, termos de uso e contrato de operador (MercadoFlow e Bipaê)

**Data:** 22/10/2026 · **Interessada:** FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, Guarapuava/PR (microempresa)
**Objeto:** revisão da política de privacidade do painel (`frontend/src/screens/legal/Privacidade.tsx`), dos termos de uso (`Termos.tsx`), da moldura comum (`LegalPage.tsx`) e da política do Bipaê (`frontend/public/bipae/privacidade.html`), com base no inventário `docs/pie/lotes/lgpd-agente-ia.md` e nos lotes `lote3-pol`, `lote3-ret`, `lote3-del` e `lote3-ia`.

> **Aviso:** este parecer foi preparado por assistente de IA com método de advocacia, mas não substitui a análise e a assinatura de advogado inscrito na OAB. Antes de publicar os textos e assinar contratos, peça a um advogado que os revise e assine.

Este parecer não declara conformidade total com a LGPD. Ele aponta o que os textos diziam, o que a lei exige e o que foi corrigido, e lista o que depende de ação do dono fora do texto.

---

## 0. Normas consultadas e situação em outubro de 2026

| Norma | Situação conferida | Fonte |
|---|---|---|
| Lei 13.709/2018 (LGPD) | Em vigor. Última alteração: **Lei 15.352, de 25/02/2026** (conversão da MP 1.317/2025), que transformou a ANPD em **Agência Nacional de Proteção de Dados**, autarquia especial (art. 55-A), e reescreveu o art. 5º, VIII (encarregado) e incluiu o art. 5º, XIX. Os arts. 6º, 7º, 9º, 11, 14, 16, 18, 19, 33 a 49 não foram alterados por ela. | Texto da Lei 15.352/2026 na Câmara (legin) e notícia da ANPD/Planalto. O site do Planalto não abriu durante a pesquisa (conexão recusada); confira a versão compilada antes de assinar. |
| Resolução CD/ANPD 2/2022 (agentes de pequeno porte), alterada pela Res. 15/2024 | Em vigor. ME é agente de pequeno porte (art. 2º, I), **salvo** tratamento de alto risco (art. 3º). Alto risco = um critério geral (larga escala ou afetar direitos fundamentais) **e** um específico (art. 4º), entre eles "decisões ... automatizadas, inclusive as destinadas a definir perfil ... **de consumo**" (art. 4º, II, c) e "tecnologias emergentes" (art. 4º, II, a). Benefícios: registro simplificado (art. 9º), dispensa de encarregado com canal ao titular (art. 11), política de segurança simplificada (art. 13), prazos em dobro (art. 14), declaração simplificada em 15 dias (art. 15). | gov.br/anpd, página da resolução |
| Resolução CD/ANPD 15/2024 (incidentes) | Em vigor. Comunicação à ANPD e aos titulares em **3 dias úteis** do conhecimento (arts. 6º e 9º); relevância = afetar significativamente direitos **e** ao menos um critério do art. 5º (dados financeiros, de autenticação, larga escala etc.); **registro de todo incidente por 5 anos** (art. 10); prazo em dobro para pequeno porte (art. 6º, § 8º, e art. 9º, § 6º). O operador não comunica a ANPD; informa o controlador. | Texto no repositório digital do MJ |
| Resolução CD/ANPD 18/2024 (encarregado) | Em vigor. Indicação por **ato formal escrito, datado e assinado** (art. 3º); substituto formal (art. 4º); para operador é facultativa (art. 6º); identidade e contato publicados em destaque no site (art. 9º); pequeno porte dispensado deve manter canal (art. 3º, § 3º). | DOU de 17/07/2024 |
| Resolução CD/ANPD 19/2024 (transferência internacional) | Em vigor desde 23/08/2024. Mecanismo + base legal (art. 9º do Regulamento); cláusulas-padrão (CPC) adotadas **integralmente e sem alteração** (art. 16); prazo para incorporar as CPC aos contratos **venceu em 23/08/2025** (art. 2º, parágrafo único); íntegra das cláusulas ao titular em 15 dias (art. 17, § 1º) e documento de transparência no site, em português (art. 17, §§ 2º e 3º). | DOU de 23/08/2024 (repositório MJ) |
| Lei 12.965/2014 (Marco Civil) | Art. 7º (VIII informação clara; X exclusão ao fim, ressalvada guarda obrigatória), art. 15 (guarda de registros de acesso a aplicação por **6 meses**, sob sigilo), art. 16, II (vedação de guardar dados excessivos). | Texto vigente (sem alteração conhecida nesses artigos) |
| Lei 8.078/1990 (CDC) | Arts. 39, 49 (arrependimento em 7 dias fora do estabelecimento), 51, I (limitação de indenização com PJ consumidora só "em situações justificáveis"), IV, XIII, 101, I (foro do domicílio do consumidor). Aplicação a B2B pela teoria finalista mitigada do STJ, quando o mercado for vulnerável. | Texto vigente |
| Código Civil | Arts. 393 (força maior), 421, 421-A (presunção de paridade em contratos empresariais, Lei 13.874/2019), 423 e 424 (adesão), 944; art. 206, § 5º, I (prescrição de 5 anos). | Texto vigente |
| CPC | Art. 63, § 1º, com a redação da Lei 14.879/2024: foro de eleição deve ter pertinência com o domicílio de uma das partes ou o local da obrigação. Guarapuava (sede da FUSE) atende. | Texto vigente |
| CTN | Arts. 173 e 174 (decadência e prescrição de 5 anos) e art. 195, parágrafo único (guarda de documentos fiscais até a prescrição). | Texto vigente |
| Lei 15.211/2025 (ECA Digital) | Em vigor desde 17/03/2026, fiscalizada pela ANPD. Alcança produtos direcionados a crianças e adolescentes ou de acesso provável por eles. MercadoFlow e Bipaê são ferramentas B2B: baixo risco de enquadramento, desde que a classificação etária e a declaração na Play Store indiquem público adulto. | gov.br/anpd (página ECA Digital) |

---

## 1. Ponto prévio: a FUSE deve contar com os benefícios de pequeno porte?

**Não deve contar com eles.** A FUSE é ME, mas o serviço trata o CPF de consumidores de vários mercados (critério geral de larga escala, art. 4º, I, e § 1º, da Res. 2/2022) e monta indicadores de recompra e frequência por cliente (perfil de consumo, art. 4º, II, c), além de usar IA (tecnologia emergente, art. 4º, II, a). Há risco real de a ANPD qualificar o tratamento como de alto risco, o que afasta o regime diferenciado (art. 3º). Consequências práticas:

- manter o encarregado formalmente indicado (já existe; falta o ato formal, item 4);
- trabalhar com os prazos simples: 15 dias para titulares (LGPD, art. 19, II) e 3 dias úteis para incidentes (Res. 15/2024). Os textos foram escritos assim e não dependem do prazo em dobro;
- fazer o registro de operações completo, não o simplificado.

---

## 2. Tabela por cláusula

### 2.1 Política de privacidade do painel (`Privacidade.tsx`)

| Trecho (antes) | Problema | Base legal | Correção feita |
|---|---|---|---|
| "Encarregado de dados (LGPD): ..." | Não dizia que o canal atende titulares **e** a ANPD. | LGPD art. 41, § 2º; Res. 18/2024, art. 9º, § 2º | Texto passou a citar o art. 41 e os dois públicos do canal. |
| "Dois papéis diferentes" | Correto no essencial, mas não citava o contrato que formaliza o papel de operador nem os dados de fornecedor pessoa física nas notas. | LGPD arts. 5º, VI e VII, 37 a 40 | Incluídos: instruções do controlador, Acordo de Tratamento de Dados (DPA), dados de terceiros nas notas. |
| "Quais dados tratamos" (notas de entrada) | Omitia que o XML de compra traz nome e CPF de fornecedor pessoa física (produtor rural, MEI). | LGPD art. 6º, VI (transparência); art. 9º | Incluído. |
| "Pagamentos: ... Não guardamos o número do cartão." | Omitia os dados de quem paga (nome, CPF/CNPJ, e-mail), que vão ao Asaas. | LGPD art. 9º, I e V | Incluído. |
| "Para que usamos" | **Não havia base legal por finalidade.** A política só listava finalidades. | LGPD arts. 7º, 9º, II; Marco Civil art. 7º, VIII | Nova seção "Para que usamos e com qual base legal": contrato (V), legítimo interesse para usuários da equipe (IX), consentimento para WhatsApp (I), obrigação legal fiscal e Marco Civil (II), exercício de direitos (VI), anonimização (art. 12). O CPF do consumidor ficou com a base definida pelo mercado. |
| "Inteligência artificial: ... provedores em planos pagos, que não usam os dados para treinar" | Afirmação absoluta. O OpenRouter recebe `data_collection=deny` e o Deepgram `mip_opt_out` no código, mas não há prova de que a API paga da DeepSeek não use as entradas. | CDC art. 37 (publicidade enganosa); LGPD art. 6º, VI | Trocado por "planos pagos, com as opções que impedem o uso para treino sempre que o provedor as oferece". Ver risco R4. |
| "Esses provedores podem processar os dados fora do Brasil (por exemplo, nos EUA)" | Transferência internacional sem país por provedor, sem mecanismo do art. 33 e sem o documento de transparência. China (DeepSeek) não era mencionada. | LGPD art. 33; Res. 19/2024, arts. 9º e 17, §§ 2º e 3º | Nova seção "Dados enviados para fora do Brasil": provedores por país (EUA, China), forma, duração, finalidade, mecanismo (CPC, art. 33, IX, art. 33, VIII), pedido da íntegra das cláusulas em 15 dias. **Só fica verdadeira depois que as CPC forem assinadas (ação A3).** |
| "Com quem compartilhamos" | Não indicava o país dos operadores. | LGPD art. 9º, V; Res. 19/2024 art. 17, § 2º, II | Países incluídos. |
| (ausente) | Não havia seção sobre incidentes. | LGPD art. 48; Res. 15/2024 arts. 6º, 9º e 10 | Nova seção: 3 dias úteis, conteúdo do aviso, aviso ao mercado quando a FUSE é operadora, registro por 5 anos. |
| "Por quanto tempo guardamos" (CPF 5 anos) | Prazo correto, mas sem justificativa; leitor não sabe por que 5 anos. | LGPD arts. 6º, III, 15 e 16; CTN arts. 173 e 174 | Citado o prazo decadencial do CTN. Ver risco R5: a obrigação fiscal é do mercado, não da FUSE. |
| "Registros de segurança: 5 anos" | Prazo maior que o mínimo do Marco Civil (6 meses) sem justificativa. | Marco Civil arts. 15 e 16, II; LGPD art. 6º, III | Justificado (fraude, defesa, prescrição de 5 anos). Ver risco R6. |
| (ausente) | Não citava backups nem logs técnicos. A exclusão não alcança backups na hora. | LGPD arts. 6º, VI, e 16 | Incluídos: logs técnicos 30 dias; backups em rodízio de até 30 dias (hoje `BACKUP_DAILY_KEEP_DAYS=14` em `deploy/backup-daily.sh`). |
| "As notas fiscais continuam no histórico, sem os dados pessoais" | **Inexato.** O job mascara só o CPF da NFC-e; os XML de compra ficam como emitidos (podem ter CPF de fornecedor) e a trilha de auditoria fica até o prazo dela. | CDC art. 37; LGPD art. 6º, VI | Corrigido para descrever o que o sistema faz. Ver risco R7. |
| "Pela LGPD, você pode pedir acesso, correção, cópia ou exclusão ... Respondemos em até 15 dias." | Lista incompleta de direitos (faltavam confirmação, anonimização/bloqueio, portabilidade, informação sobre compartilhamento e sobre não consentir, oposição, revisão de decisão automatizada); sem verificação de identidade; sem gratuidade; prazo sem distinguir resposta simplificada e completa. | LGPD arts. 18, I a IX, §§ 1º, 2º, 4º, 5º e 8º; art. 19; art. 20 | Lista completa, como pedir, verificação de identidade, gratuidade, prazos do art. 19, reclamação à ANPD e ao Procon. |
| "Autoridade Nacional de Proteção de Dados" | Nome mudou em 2026. | LGPD art. 55-A (Lei 15.352/2026) | "Agência Nacional de Proteção de Dados (ANPD)". |
| (ausente) | Nada sobre crianças e adolescentes. | LGPD art. 14; Lei 15.211/2025 | Nova seção: serviço B2B, não destinado a menores; jovem aprendiz sob responsabilidade do mercado. |
| (ausente) | Nada sobre armazenamento no navegador. | Marco Civil art. 7º, VIII | Seção curta: só o necessário; sem cookies de publicidade (conferido: não há rastreadores no front). |
| "Mudanças nesta política" | Sem versão, sem antecedência, sem novo consentimento quando a finalidade muda. | LGPD arts. 8º, § 6º, e 9º, § 2º | Versão `2026-10-22`, aviso com 15 dias, novo consentimento quando cabível. |

### 2.2 Termos de uso (`Termos.tsx`)

| Trecho (antes) | Problema | Base legal | Correção feita |
|---|---|---|---|
| "Ao criar a conta, você confirma que leu e aceita..." | Aceite por navegação (texto abaixo do botão, sem caixa de seleção e sem registro de versão no painel). Prova fraca. Não havia instrumento do art. 39 com o mercado. | LGPD arts. 8º, § 2º, e 39; CC art. 107; MP 2.200-2/2001, art. 10, § 2º | O DPA passou a integrar os termos e pode ser pedido por e-mail. **Registro do aceite exige mudança de sistema (ação S1).** |
| "As sugestões e respostas da IA ... podem errar" | Adequado. Faltava dizer que a decisão final é do mercado também na autonomia automática. | CDC art. 6º, III; CC art. 422 | Incluído. |
| "Como controlador ... informar os consumidores" | Correto; faltava exemplo concreto do dever de transparência no caixa. | LGPD arts. 6º, VI, 9º e 39 | Exemplo do aviso no caixa e da política do mercado. |
| "avisar o mercado se houver incidente" | Sem prazo. | LGPD art. 48; Res. 15/2024 (o controlador tem 3 dias úteis; o operador deve avisar antes) | Prazo de até 48 horas depois de confirmar, alinhado ao DPA. |
| "Você pode cancelar quando quiser" | Sem menção ao direito de arrependimento quando houver relação de consumo. | CDC art. 49 | Incluído, condicionado à relação de consumo. Ver ação S2 (feita no lote 4: botão de desistência com estorno). |
| "Podemos suspender ... avisando antes sempre que possível" | Válido, mas sem hipóteses claras nem motivo. | CDC art. 51, IV; CC art. 422 | Hipóteses (violação, risco à segurança, falta de pagamento) e aviso com motivo. |
| (ausente) | Não havia limitação de responsabilidade. | CC arts. 393, 421-A, 424 e 944; CDC art. 51, I; LGPD arts. 42 a 45 | Nova cláusula: teto de 12 meses de mensalidades entre empresas, exclusão de lucros cessantes e danos indiretos, força maior; não vale para dolo ou culpa grave, nem perante titulares e consumidores; limite do CDC se o mercado for consumidor. |
| "Fica eleito o foro da comarca de Guarapuava/PR, salvo regra legal diferente" | Genérico demais; o consumidor pode demandar no seu domicílio e a lei de 2024 exige pertinência do foro. | CPC art. 63, § 1º (Lei 14.879/2024); CDC art. 101, I | Foro de Guarapuava entre empresas (sede da FUSE) e foro do domicílio do consumidor quando houver relação de consumo. |
| "Quando estes termos mudarem ..." | Alteração unilateral sem antecedência e sem saída. | CDC art. 51, XIII; CC art. 422 | Aviso com 15 dias e direito de cancelar sem multa antes da vigência. |

### 2.3 Política do Bipaê (`privacidade.html`)

Mesmas correções da política do painel, adaptadas ao app: bases legais por finalidade, papéis (fornecedor pessoa física no XML), países dos provedores, transferência internacional com remissão à seção completa do painel, incidentes, backups, texto exato da exclusão, lista completa de direitos e prazos do art. 19, menores, versão e antecedência de mudança, novo nome da ANPD e CNPJ no rodapé.

### 2.4 Moldura (`LegalPage.tsx`)

Incluída a constante `LEGAL_VERSION = '2026-10-22'`, mostrada no topo das duas páginas. É a versão que o registro de aceite (ação S1) deve gravar.

---

## 3. Riscos por gravidade

| # | Gravidade | Risco | Fundamento | O que reduz |
|---|---|---|---|---|
| R1 | **Alta** | Transferência internacional para EUA e China sem cláusulas-padrão da ANPD assinadas. O prazo de adequação venceu em 23/08/2025. O art. 33, IX (execução de contrato) cobre o representante que contrata, mas é fraco para os usuários da equipe e não cobre consumidores. | LGPD art. 33; Res. 19/2024, arts. 2º, parágrafo único, 9º e 16 | Ação A3. Até lá, minimizar dados enviados à IA (o código já não envia CPF) e permitir desligar IA e voz. |
| R2 | **Alta** | Uso do CPF da NFC-e (informado para fins fiscais e de programas de nota) para indicadores de recompra. A finalidade secundária precisa ser compatível, ter base legal do mercado (provável legítimo interesse, com teste de balanceamento) e aviso ao consumidor. Se o mercado não fizer, a FUSE responde solidariamente se tiver descumprido instruções ou a lei. | LGPD arts. 6º, I e II, 7º, IX, 10, 37, 39 e 42, § 1º, I | DPA (art. 39) com instrução expressa do mercado; modelo de aviso no caixa; teste de legítimo interesse (ação A5). |
| R3 | **Alta** | Ausência de registro das operações de tratamento, de plano de resposta a incidentes e de registro de incidentes. São as primeiras coisas pedidas numa fiscalização. | LGPD arts. 37, 38, 48 e 50; Res. 15/2024, art. 10 | Ações A1 e A2. |
| R4 | Média | Afirmações sobre "não treinar" que dependem dos termos de cada provedor (em especial a DeepSeek). | CDC art. 37; LGPD art. 6º, VI | Texto já foi suavizado. Conferir os termos (ação A3). |
| R5 | Média | O prazo de 5 anos do CPF se apoia no CTN, mas a obrigação de guarda fiscal é do **mercado** (emitente), não da FUSE. O indicador de recompra usa só 365 dias. Como operadora, a FUSE pode guardar por 5 anos se o mercado instruir (DPA), mas, sem instrução, o prazo pode ser visto como excessivo. | LGPD arts. 6º, III, 15, 16 e 39; CTN arts. 173, 174 e 195, parágrafo único | Instrução expressa no DPA (já incluída como cláusula). Avaliar, como mudança de sistema futura, mascarar antes (por exemplo, 13 meses) e manter o XML original só no sistema do mercado. **Não alterei a regra de produto.** |
| R6 | Média | Auditoria com IP e navegador por 5 anos. O Marco Civil exige 6 meses; ir além exige finalidade e proporcionalidade. 5 anos é defensável pela prescrição (CC art. 206, § 5º, I; CDC art. 27) e pelo registro de incidentes (Res. 15/2024, art. 10), mas o IP é o dado menos necessário depois de 1 ano. | Marco Civil arts. 15 e 16, II; LGPD art. 6º, III | Justificativa já está no texto. Mudança de sistema sugerida (S4): apagar IP e user-agent depois de 12 meses e manter o evento por 5 anos. Decisão do dono. |
| R7 | Média | Depois da exclusão da conta, a FUSE fica com XML de compra (com possível CPF de fornecedor) de um cliente que já saiu. A obrigação fiscal é do mercado; o operador deve devolver ou eliminar ao fim do contrato. | LGPD arts. 15, 16 e 39; Marco Civil art. 7º, X | Texto já está fiel ao sistema. Mudança sugerida (S3): oferecer exportação e eliminar ou anonimizar os XML num prazo definido depois do fim do contrato. |
| R8 | Média | Aceite dos termos sem registro (painel). Em disputa, a FUSE terá dificuldade de provar a versão aceita, e o consentimento do WhatsApp precisa de prova. | LGPD art. 8º, § 2º; CC art. 107 | Ação S1. |
| R9 | Média | Arrependimento em 7 dias, se o mercado for consumidor: o fluxo cancela sem estorno. | CDC art. 49 | Resolvido (lote 4, ação S2): botão "Desistir da contratação (7 dias)" em Minha assinatura estorna o primeiro pagamento no Asaas e volta ao Grátis. |
| R10 | Baixa | Texto livre (auditoria, CRM, pergunta à IA) pode conter dados pessoais não tratados pela retenção. | LGPD art. 6º, III | Aviso no texto para não digitar dados de terceiros na IA; revisar o texto livre na exclusão (pendência 2 do `lote3-del`). |
| R11 | Baixa | Stripe aparece no código e nos textos, mas não na lista de operadores informada pelo dono. | LGPD art. 9º, V | Resolvido (lote 4): o dono confirmou que a Stripe não é mais usada; a integração saiu do código e a Stripe saiu da política, dos termos e da política do Bipaê. |
| R12 | Baixa | ECA Digital: o app está na Play Store. Classificação etária ou declaração de público errada pode atrair a lei. | Lei 15.211/2025 | Conferir que a ficha da Play Store declara público adulto e uso profissional. |

---

## 4. O que exige ação do dono fora do texto

### 4.1 Documentos e governança (sem mudança de sistema)

| # | Ação | Fundamento | Prioridade |
|---|---|---|---|
| A1 | **Registro das operações de tratamento** (planilha basta): para cada finalidade, dados, titulares, base legal, papel (controlador/operador), operadores e países, prazo de retenção e medidas de segurança. O inventário `lgpd-agente-ia.md` e as tabelas da política servem de ponto de partida. Anexar o teste de balanceamento de cada uso por legítimo interesse. **Situação: minuta pronta, falta assinar** (`REGISTRO_OPERACOES_TRATAMENTO.md`, com 14 operações, LIAs e modelo de LIA para o mercado). | LGPD arts. 37 e 10, § 3º | P1 |
| A2 | **Plano de resposta a incidentes** (1 a 2 páginas): quem decide, como avaliar a relevância (Res. 15/2024, art. 5º), modelos de comunicação à ANPD (formulário do peticionamento eletrônico) e ao titular, aviso aos mercados em até 48 horas, e **registro de todos os incidentes por 5 anos** (art. 10). **Situação: minuta pronta, falta assinar** (`PLANO_RESPOSTA_INCIDENTES.md`; falta preencher telefones, substituto e advogado). | LGPD arts. 46, 48 e 50; Res. 15/2024 | P1 |
| A3 | **Cláusulas-padrão da ANPD** (Anexo II da Res. 19/2024, sem alterar o texto) com OpenRouter, OpenAI, DeepSeek, Deepgram, Resend e Meta. Grandes provedores costumam ter adendo para o Brasil; verifique no painel de cada um. Onde o provedor recusar, a decisão é do dono: (a) deixar o recurso só para quem consentir em destaque (art. 33, VIII), (b) trocar por provedor que aceite, ou (c) desligar. Guarde as cláusulas para entregar ao titular em 15 dias (art. 17, § 1º). **A frase da política sobre cláusulas-padrão só é verdadeira depois disso.** | LGPD art. 33; Res. 19/2024 | P0 |
| A4 | **Ato formal de designação do encarregado**, escrito, datado e assinado pelo sócio administrador, com atividades e substituto. Guardar para apresentar à ANPD. Considere um e-mail com domínio próprio (por exemplo, privacidade@mercadoflow.com) em vez de Gmail. **Situação: minuta pronta, falta assinar** (`ATO_NOMEACAO_ENCARREGADO.md`; falta indicar o substituto, o revisor externo, CPF e endereço da sede). O ato declara o possível conflito de interesse de o encarregado ser também sócio administrador (Res. 18/2024, art. 19, § 1º, II) e as medidas para reduzi-lo. | Res. 18/2024, arts. 3º, 4º, 9º, 19 a 21 | P1 |
| A5 | **Kit para o mercado (controlador):** modelo de aviso no caixa ("Ao informar seu CPF na nota, ele também é usado para estatísticas de compra; saiba mais em ...") e modelo de política para o site do mercado. | LGPD arts. 6º, VI, 9º e 39 | P1 |
| A6 | **DPA com os mercados:** usar `DPA_OPERADOR.md` como minuta, revisada por advogado. | LGPD art. 39 | P0 |
| A7 | **Contratos com operadores brasileiros** (Asaas, Hostinger, Meu Danfe): guardar os termos aceitos e conferir as cláusulas de proteção de dados, a localização dos dados e quem da Hostinger tem acesso remoto ao servidor. | LGPD arts. 39 e 42 | P2 |
| A8 | **Canal do titular:** caixa de entrada monitorada, procedimento de verificação de identidade, controle de prazo (15 dias) e modelo de resposta. Inclui o fluxo do consumidor final: encaminhar ao mercado em até 2 dias úteis. | LGPD arts. 18, 19 e 41; Res. 18/2024 | P1 |
| A9 | Revisar a ficha da Play Store (segurança dos dados e público) para ficar igual à política nova. | Política da Google Play; Lei 15.211/2025 | P2 |
| A10 | Conferir o texto compilado da LGPD no Planalto (inacessível durante esta pesquisa) e os termos de uso de dados de cada provedor de IA. | — | P2 |
| A11 | **Google (Gmail) não aparece como operador.** A caixa do encarregado e do suporte fica no Gmail (EUA), mas a política e o DPA não citam o Google. Incluir o Google na política ou trocar por e-mail de domínio próprio num provedor que ofereça as cláusulas-padrão. Achado no registro de operações (OP-10). | LGPD arts. 9º, V, e 33 | P1 |
| A12 | **Backup diário na mesma VPS e sem cifragem.** Quem tomar o servidor leva também os backups. Mandar uma cópia cifrada para fora da VPS, testar a restauração a cada 3 meses e conferir quanto tempo o backup semanal da Hostinger guarda (a política fala em "até 30 dias"). Ver `PLANO_RESPOSTA_INCIDENTES.md`, seção 9. | LGPD arts. 6º, VII, e 46 | P1 |

### 4.2 Mudanças de sistema que a lei recomenda ou exige (não feitas aqui)

| # | Mudança | Fundamento | Prioridade |
|---|---|---|---|
| S1 | **Aceite com registro** no cadastro do painel: caixa de seleção (não marcada) para Termos + Política + DPA, gravando usuário, mercado, data e hora (UTC e Brasília), IP, versão (`LEGAL_VERSION`) e hash do texto. Pedir novo aceite quando a versão mudar. O Bipaê já faz algo parecido para os termos da conferência (`confere_*.terms_version`). | LGPD arts. 8º, § 2º, e 39; CC art. 107 | P1 |
| S2 | Fluxo ou procedimento de suporte para estorno em 7 dias quando o contratante for consumidor. | CDC art. 49 | Feito (lote 4): vale para a primeira assinatura paga da conta, até 7 dias corridos do primeiro pagamento confirmado; estorno integral pelo Asaas e volta ao Grátis na hora. Renovações não entram. Os termos descrevem a regra. |
| S3 | Ao fim do contrato: oferecer exportação e eliminar ou anonimizar os XML de compra e demais dados do mercado num prazo definido (sugestão: 90 dias após a anonimização da conta), salvo instrução do mercado. | LGPD arts. 15, 16 e 39; Marco Civil art. 7º, X | P2 |
| S4 | Separar a retenção do IP e do user-agent (12 meses) da retenção do evento de auditoria (5 anos). | Marco Civil arts. 15 e 16, II; LGPD art. 6º, III | P3 |
| S5 | Ferramenta para anonimizar o CPF de um consumidor específico a pedido do mercado (pendência do `lote3-ret`). Sem ela, a FUSE não consegue cumprir instrução do controlador no prazo. | LGPD arts. 18, IV e VI, e 39 | P1 |
| S6 | Exportação dos dados pessoais do **usuário** (conta, auditoria, mensagens) para atender acesso e portabilidade. Hoje só existe exportação dos dados do mercado. | LGPD arts. 18, II e V, e 19 | P2 |
| S7 | Registro de consentimento do WhatsApp (data, hora, número, texto mostrado) e da revogação ("PARAR"). | LGPD art. 8º, §§ 2º e 5º | P2 |

---

## 5. Fontes consultadas

- Lei 15.352/2026: https://www2.camara.leg.br/legin/fed/lei/2026/lei-15352-25-fevereiro-2026-798731-publicacaooriginal-178208-pl.html e https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-ganha-nova-estrutura-e-se-consolida-como-agencia-reguladora
- Resolução CD/ANPD 2/2022: https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022
- Resolução CD/ANPD 15/2024: https://bibliotecadigital.mj.gov.br/bitstream/1/12879/2/RES_ANPD_2024_15.html
- Resolução CD/ANPD 18/2024: DOU de 17/07/2024 (https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-18-de-16-de-julho-de-2024-572632074)
- Resolução CD/ANPD 19/2024: https://bibliotecadigital.mj.gov.br/bitstream/1/13458/2/RES_ANPD_2024_19.pdf
- ECA Digital: https://www.gov.br/anpd/pt-br/assuntos/eca-digital
- LGPD, Marco Civil, CDC, Código Civil, CPC e CTN: textos do Planalto (planalto.gov.br/ccivil_03). O site recusou a conexão durante a pesquisa; os artigos citados não foram alterados pela Lei 15.352/2026, mas a versão compilada deve ser conferida pelo advogado que assinar.
