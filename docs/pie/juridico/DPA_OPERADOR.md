# Acordo de Tratamento de Dados Pessoais (minuta)

**Versão:** 2026-10-22 · **Natureza:** contrato entre controlador e operador, nos termos do art. 39 da Lei nº 13.709/2018 (LGPD)

> Minuta preparada para revisão. Antes de usar, peça a um advogado inscrito na OAB que a revise e aprove. Os trechos entre colchetes são preenchidos no aceite.

---

## Partes

**CONTROLADOR:** o mercado identificado no cadastro do MercadoFlow, [razão social], CNPJ [nº], representado pela pessoa que faz o aceite eletrônico em nome dele ("Mercado").

**OPERADORA:** FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, com sede em Guarapuava/PR, que presta o serviço MercadoFlow (painel, agente do PDV e app Bipaê) ("FUSE").

Este Acordo integra os Termos de uso do MercadoFlow. Se houver conflito sobre tratamento de dados pessoais, vale este Acordo.

---

## Cláusula 1. Definições

Os termos "dado pessoal", "titular", "controlador", "operador", "tratamento", "anonimização", "incidente de segurança" e "transferência internacional" têm o sentido da LGPD (art. 5º) e das resoluções da Agência Nacional de Proteção de Dados (ANPD). "Suboperador" é a empresa contratada pela FUSE que trata dados pessoais do Mercado para prestar o serviço.

## Cláusula 2. Objeto e papéis

2.1. Este Acordo regula o tratamento, pela FUSE, dos dados pessoais de que o Mercado é controlador e que chegam ao MercadoFlow para a prestação do serviço ("Dados do Mercado"), em especial:

| Categoria de titular | Dados | Origem |
|---|---|---|
| Consumidores do Mercado | CPF ou CNPJ informado na NFC-e, com data, valor e itens da compra | Agente do PDV (XML das NFC-e) |
| Fornecedores pessoas físicas (produtor rural, MEI) | Nome, CPF, endereço e telefone que constem do XML da NF-e de compra | Bipaê, Sefaz, Meu Danfe, importação |
| Contatos comerciais de fornecedores | Nome, e-mail e telefone cadastrados pelo Mercado | Painel |
| Outros dados que o Mercado inserir em campos livres | Conforme inserido | Painel e Bipaê |

2.2. **Finalidades autorizadas:** (a) receber, guardar e organizar as notas e mostrar ao Mercado vendas, margens, estoque, compras e conferência; (b) calcular indicadores de recompra e frequência com o CPF pseudonimizado (HMAC com chave própria do Mercado) e exibição só em grupos de pelo menos 5 consumidores; (c) gerar respostas e sugestões de inteligência artificial **sem envio de CPF de consumidores**; (d) cumprir as rotinas de retenção, anonimização e exclusão descritas na Cláusula 9; (e) cumprir obrigações legais e ordens de autoridade.

2.3. Os dados das pessoas que usam o MercadoFlow (conta, login, cobrança, registros de segurança, WhatsApp) **não** fazem parte deste Acordo: a FUSE é controladora deles, conforme a Política de privacidade.

2.4. **Duração:** enquanto durar o contrato de uso do MercadoFlow e, depois dele, pelo tempo necessário para cumprir a Cláusula 9.

## Cláusula 3. Instruções do controlador

3.1. A FUSE trata os Dados do Mercado **somente** segundo as instruções do Mercado (art. 39 da LGPD). São instruções documentadas: este Acordo, os Termos de uso, as configurações escolhidas pelo Mercado no painel (por exemplo, integrações, IA, fabricantes) e pedidos escritos pelo canal de privacidade.

3.2. **Instrução de retenção:** o Mercado instrui a FUSE a manter o CPF do consumidor em claro por 5 anos contados da data de emissão da nota, prazo que acompanha a decadência tributária (arts. 173 e 174 do CTN), e a mascará-lo depois disso. O Mercado pode pedir prazo menor por escrito; a FUSE informará se a mudança depende de ajuste técnico e em quanto tempo será feita.

3.3. A FUSE avisará o Mercado se entender que uma instrução viola a LGPD ou outra lei, e poderá suspender o cumprimento dessa instrução até que seja esclarecida.

3.4. A FUSE não usará os Dados do Mercado para finalidade própria, salvo dados anonimizados que não permitam identificar titulares nem o Mercado (art. 12 da LGPD).

## Cláusula 4. Deveres do Mercado (controlador)

4.1. Definir e documentar a base legal para cada uso dos dados dos consumidores, inclusive para os indicadores de recompra (por exemplo, legítimo interesse, com o teste de balanceamento do art. 10 da LGPD).

4.2. Informar os consumidores de forma clara, por exemplo com aviso no caixa e na política de privacidade do Mercado, indicando que usa um serviço contratado para guardar e analisar as notas.

4.3. Responder aos pedidos dos titulares e comunicar incidentes à ANPD e aos titulares quando for o caso, com o apoio da FUSE.

4.4. Proteger os computadores onde o agente do PDV está instalado (senha, antivírus, acesso restrito), porque a fila local do agente fica neles.

4.5. Não inserir dados pessoais sensíveis nem dados de crianças em campos livres do serviço.

## Cláusula 5. Confidencialidade e pessoal

5.1. Só acessam os Dados do Mercado as pessoas da FUSE que precisam deles para suporte, correção de falhas ou segurança, obrigadas a sigilo por contrato ou por dever legal.

5.2. Todo acesso administrativo fica registrado na trilha de auditoria.

## Cláusula 6. Segurança

6.1. A FUSE mantém medidas técnicas e administrativas adequadas ao risco (art. 46 da LGPD), entre elas:

- comunicação criptografada (HTTPS/TLS) entre agente, app, painel e servidor;
- isolamento dos dados por mercado no banco (controle de acesso por linha);
- senhas com hash de mão única; segredos, chaves de integração e certificado A1 cifrados (AES-256-GCM);
- assinatura das mensagens do agente e verificação de integridade das atualizações;
- pseudonimização do CPF para os indicadores de recompra e exibição só em grupos de 5 ou mais;
- trilha de auditoria de ações relevantes;
- cópias de segurança diárias, em rodízio de até 30 dias;
- servidor no Brasil (Hostinger).

6.2. A FUSE pode trocar uma medida por outra de eficácia igual ou maior, sem reduzir o nível de proteção.

## Cláusula 7. Suboperadores

7.1. O Mercado autoriza, de forma geral, os suboperadores abaixo:

| Suboperador | Serviço | País do tratamento | Dados do Mercado envolvidos |
|---|---|---|---|
| Hostinger | Servidor (VPS) | Brasil | Todos (armazenamento) |
| Asaas | Cobrança | Brasil | Nenhum dado de consumidor (só dados de quem paga, fora deste Acordo) |
| Resend | E-mail transacional | EUA | Nenhum dado de consumidor, salvo se o Mercado inserir em campo que vá por e-mail |
| OpenRouter | Roteamento de IA (só provedores que não guardam dados) | EUA e país do modelo escolhido | Números da loja e textos de produtos e fornecedores; sem CPF |
| OpenAI | Modelos de IA | EUA | Idem |
| DeepSeek | Modelos de IA | China | Idem |
| Deepgram | Transcrição de voz | EUA | Áudio da pergunta do usuário |
| Meta (WhatsApp) | Avisos ao lojista | EUA | Avisos sobre a loja; sem CPF |
| Meu Danfe | Consulta de NF-e pela chave | Brasil | Só a chave de acesso (o XML retornado pode conter dados de fornecedor) |

7.2. A FUSE avisará o Mercado, pelo painel ou por e-mail, com pelo menos 15 dias de antecedência, antes de incluir ou trocar um suboperador. O Mercado pode se opor por motivo razoável ligado à proteção de dados; se não houver solução, pode encerrar o contrato sem multa.

7.3. A FUSE exigirá de cada suboperador obrigações de proteção de dados equivalentes às deste Acordo e responde perante o Mercado pelo que o suboperador fizer, nos limites da Cláusula 13.

## Cláusula 8. Transferência internacional

8.1. Só há transferência internacional de Dados do Mercado nos usos listados na Cláusula 7 e apenas com o mínimo necessário. O CPF de consumidores não é enviado para fora do Brasil.

8.2. A FUSE adota, para cada suboperador estrangeiro, um mecanismo válido do art. 33 da LGPD e do art. 9º do Regulamento aprovado pela Resolução CD/ANPD nº 19/2024, preferencialmente as cláusulas-padrão contratuais da ANPD (Anexo II), sem alteração. A FUSE entrega ao Mercado, a pedido, cópia das cláusulas em até 10 dias, para que ele possa atender o titular no prazo de 15 dias do art. 17, § 1º, daquela Resolução.

8.3. O Mercado pode desligar a inteligência artificial e a voz a qualquer momento, o que interrompe a transferência correspondente.

## Cláusula 9. Retenção, devolução e eliminação

9.1. Durante o contrato, valem as regras de retenção da Política de privacidade, entre elas: CPF do consumidor mascarado 5 anos após a emissão da nota; fila local do agente com notas enviadas apagada em 30 dias; cópias de segurança em rodízio de até 30 dias.

9.2. **Fim do contrato ou exclusão da conta:** (a) antes de pedir a exclusão, o Mercado pode exportar os dados da loja (nos planos com essa opção) ou pedir uma cópia pelo canal de privacidade; (b) o acesso é bloqueado na hora e o Mercado tem 30 dias para desistir; (c) passado o prazo, a FUSE mascara o CPF dos consumidores em todas as notas, apaga os perfis de recompra e a chave de pseudonimização (o que impede ligar os indicadores a qualquer pessoa) e anonimiza os dados de contato; (d) os dados restantes saem das cópias de segurança no rodízio delas.

9.3. Ficam guardados, depois da exclusão, só os dados que a lei obriga a FUSE a manter ou que são necessários para o exercício de direitos (art. 16, I, da LGPD), como registros de cobrança e de segurança, pelo prazo correspondente. As notas de venda (com CPF mascarado) e os XML de compra são mantidos conforme a Política de privacidade vigente; o Mercado pode pedir a eliminação desses documentos, e a FUSE informará o prazo técnico para atender.

9.4. A FUSE confirma ao Mercado, por e-mail, a conclusão da eliminação ou anonimização.

## Cláusula 10. Pedidos dos titulares

10.1. Se um titular procurar a FUSE sobre Dados do Mercado, a FUSE encaminha o pedido ao Mercado em até 2 dias úteis e não responde ao mérito sem instrução, salvo para informar ao titular quem é o controlador.

10.2. A FUSE ajuda o Mercado a responder, com as informações e ações técnicas disponíveis (localização, cópia, correção, anonimização do CPF de um consumidor), em prazo que permita ao Mercado cumprir os 15 dias do art. 19 da LGPD.

## Cláusula 11. Incidentes de segurança

11.1. A FUSE avisa o Mercado **sem demora injustificada e em até 48 horas** depois de confirmar um incidente de segurança que afete Dados do Mercado, mesmo que ainda não tenha todas as informações.

11.2. O aviso traz, assim que disponíveis: descrição do incidente, data em que foi conhecido, categorias e quantidade aproximada de titulares e de dados, riscos prováveis, medidas tomadas e planejadas, e o contato do encarregado da FUSE. Esse conteúdo segue o art. 48, § 1º, da LGPD e os arts. 6º e 9º da Resolução CD/ANPD nº 15/2024, para que o Mercado possa comunicar a ANPD e os titulares em 3 dias úteis.

11.3. A FUSE registra o incidente e o mantém por pelo menos 5 anos (art. 10 da Resolução CD/ANPD nº 15/2024), não comunica a ANPD nem os titulares em nome do Mercado sem autorização dele (salvo obrigação legal própria) e coopera na investigação e na mitigação.

## Cláusula 12. Auditoria e prestação de contas

12.1. A FUSE fornece ao Mercado, a pedido feito com 15 dias de antecedência e no máximo uma vez por ano (ou a qualquer tempo depois de incidente ou por ordem da ANPD), as informações necessárias para demonstrar o cumprimento deste Acordo: descrição das medidas de segurança, lista de suboperadores e mecanismos de transferência, e o registro das operações de tratamento referentes ao Mercado (art. 37 da LGPD).

12.2. Auditoria presencial ou por terceiro, quando necessária, será feita em horário comercial, por profissional sob sigilo, sem acesso a dados de outros clientes, com custo a cargo do Mercado, salvo se apontar descumprimento relevante da FUSE.

## Cláusula 13. Responsabilidade

13.1. Cada parte responde pelos danos que causar ao violar a LGPD ou este Acordo. A FUSE responde solidariamente perante o titular quando descumprir a lei ou as instruções lícitas do Mercado (art. 42, § 1º, I, da LGPD); o Mercado responde pelas decisões que toma como controlador, inclusive a base legal e a informação aos consumidores.

13.2. Entre as partes, aplica-se o limite de responsabilidade dos Termos de uso, que não vale para dolo, culpa grave nem para a violação deliberada deste Acordo. Nenhuma cláusula limita os direitos dos titulares ou dos consumidores perante qualquer das partes (arts. 42 a 45 da LGPD).

13.3. Quem indenizar o titular por dano causado pela outra parte pode cobrar dela o que pagou, na medida da participação dela no dano (art. 42, § 4º, da LGPD).

## Cláusula 14. Disposições gerais

14.1. Mudanças neste Acordo seguem o procedimento de mudança dos Termos de uso (aviso com 15 dias e direito de encerrar sem multa). Mudança exigida por lei ou pela ANPD vale a partir da exigência.

14.2. Vale a lei brasileira. Foro: comarca de Guarapuava/PR, sede da FUSE (art. 63 do CPC), salvo relação de consumo, caso em que o Mercado pode demandar no seu domicílio (art. 101, I, do CDC).

14.3. Contatos: encarregado da FUSE, Luiz Fernando Martins Oliveira, fuseagencia10@gmail.com. Contato de privacidade do Mercado: [nome e e-mail informados no aceite].

---

## Anexo: como o Mercado aceita este Acordo (sugestão de implementação)

**Forma:** aceite eletrônico no cadastro (contrato de adesão, com prova por registro). A validade do documento eletrônico aceito pelas partes está no art. 10, § 2º, da MP 2.200-2/2001 e no art. 107 do Código Civil.

**Tela de cadastro (e tela de "novo aceite" para quem já é cliente):**

1. Caixa de seleção **desmarcada**: "Li e aceito os Termos de uso, a Política de privacidade e o Acordo de Tratamento de Dados (versão 2026-10-22), e declaro que posso representar a empresa." Cada documento com link que abre o texto completo.
2. Campo opcional: nome e e-mail do contato de privacidade do mercado (Cláusula 14.3).
3. O botão "Criar conta" só habilita com a caixa marcada.
4. Clientes atuais: no primeiro login depois da publicação, uma tela de aceite bloqueia o uso até o dono aceitar. Membros da equipe não aceitam o DPA; só o dono ou quem representa o mercado.

**O que gravar (tabela nova, por exemplo `legal_acceptances`, só inserção, sem update):**

| Campo | Exemplo |
|---|---|
| `market_id`, `user_id` | quem aceitou e por qual mercado |
| `document` | `TERMS`, `PRIVACY`, `DPA` (uma linha por documento) |
| `version` | `2026-10-22` (constante `LEGAL_VERSION` do front, também validada no backend) |
| `content_sha256` | hash do texto exato mostrado |
| `accepted_at` | data e hora em UTC (exibir em Brasília) |
| `ip`, `user_agent` | origem do aceite (IP do proxy confiável, como no `AuditService`) |
| `representative_name`, `representative_email` | nome e e-mail de quem aceitou |
| `privacy_contact_email` | contato de privacidade do mercado, se informado |

**Prova e acesso:** mandar ao e-mail do dono uma confirmação com a versão, a data e a hora e o link do PDF do DPA. Mostrar em Configurações › Conta a versão aceita, quando e por quem, com botão para baixar a cópia. Guardar os registros de aceite enquanto durar o contrato e por mais 5 anos (prescrição, art. 206, § 5º, I, do Código Civil).
