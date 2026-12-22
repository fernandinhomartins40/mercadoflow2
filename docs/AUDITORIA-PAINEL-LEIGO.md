# Auditoria do painel do mercado: o que confunde o usuário leigo

20/10/2026. Base: 21 telas do painel `/app` capturadas em produção (mercadoflow.com), no
computador (1440 px) e no celular (390 px), logado como dono da loja de teste
(fuseagencia10). Além das telas, abri os menus, as abas e um produto. Os prints estão em
[auditoria-painel-leigo/](auditoria-painel-leigo/).

Contexto da conta no dia: agente parado há 11 dias (última nota em 05/10), assinatura
cancelada e válida até 02/01/2027, 39 decisões abertas, nenhum fornecedor na região.

---

## 1. Diagnóstico em uma frase

O visual ficou bonito e consistente, mas cada tela oferece **três ou quatro jeitos de ir a
algum lugar**, usa **palavras diferentes para a mesma coisa**, mostra **números que
brigam entre si** e **esconde o único problema que importava** (o caixa não manda venda há
11 dias). O leigo não sabe por onde começar nem em qual número acreditar.

## 2. O que foi medido

| Tela | Palavras | Altura no celular | Principal problema visto no print |
|---|---|---|---|
| Início | 707 | **5.464 px** (6 telas de rolagem) | manchete "5 produtos puxam a venda" com o agente parado há 11 dias |
| Decidir | 478 | 1.749 px | "R$ 116.807 de ganho possível", mas a 1ª decisão mostra impacto de R$ 156 |
| Decidir › No que deu | — | **9.354 px** no computador | a mesma lista aparece duas vezes; quase tudo "Expirou" |
| Clientes | 474 | 4.674 px | "Recompra 0,5%" ao lado de "622 de 1.361 voltaram" |
| Produtos › Todos | — | — | leva de 10 s a vários minutos; mostra "0 produtos" enquanto carrega |
| Mapa da loja | 300 | 2.918 px | 42 botões; abre no editor de planta, não no mapa de calor |
| Caixas e agente | 140 | 1.850 px | órbita repete as 3 abas logo abaixo |
| Indústrias e distribuidores | 94 | — | página inteira vazia |
| Vendedores e campanhas | 181 | — | página inteira vazia, mesmo assunto da anterior |

Para o dono desta loja, **4 dos 13 itens do menu estão vazios** (Indústrias, Vendedores,
Campanhas, Resultado das promoções).

---

## 3. Os 12 problemas, do mais grave ao menos

### 3.1 O Início não fala do que está errado
*Prints: 01-inicio-d, 01-inicio-m-top, 04-rede-d*

- Os caixas não mandam venda há 11 dias, mas a manchete é "5 produtos puxam a venda da
  sua loja". O aviso aparece só como um texto vermelho pequeno no canto ("Agente parado:
  ver caixas") e uma frase na faixa do Tino ("Não chegaram vendas de ontem").
- **No celular esse aviso some**: o topo mostra só "Sua loja / Início".
- "Como a loja vendeu › Último dia" mostra o dia 05/10 (15 dias atrás) sem dizer isso
  claramente. A semana aparece como "Sua semana fechou em R$ 4.483,06, -93%". O dono lê que
  a loja quebrou, mas o que aconteceu é que os dados pararam de chegar.
- Com a assinatura cancelada, a faixa amarela se repete em **todas** as 21 telas.

### 3.2 Números que brigam entre si ou não fazem sentido
*Prints: 01-inicio-d, 02-decidir-d, 05-clientes-d, 31a, 31b, 11-encartes-d, 15-assinatura-d, 16-planos-d*

| Onde | O que aparece | Por que confunde |
|---|---|---|
| Início e Decidir | "R$ 116.807,08 de ganho possível"; 1º item "R$ 28.810,76" | ao abrir o item, "Impacto da sua decisão: R$ 156,25" |
| No que deu | revisar preço de "Óleo de Coco 200 ml: você cobra R$ 2,28, o mercado R$ 26,27" vale **R$ 20.628** | preço de origem claramente errado, e mesmo assim vira um valor enorme |
| Seu dinheiro na loja | "1371 dias" de estoque; "Na prateleira R$ 1.584" = "Dinheiro parado R$ 1.584" | o estoque inteiro aparece como parado; "estoque de 0% do que você vende" |
| Clientes | card "Recompra 0,5%", texto "622 de 1.361 clientes voltaram" | 622 de 1.361 são 46% |
| Clientes | manchete "Quem volta sustenta a loja" | a linha de baixo diz que quem volta gasta R$ 103 e quem veio uma vez gasta R$ 174 |
| No que deu | "34 aceitas" e "31 decisões aceitas estão sendo acompanhadas" | dois números para a mesma coisa |
| No que deu | badge "Expirou" e, ao lado, "Sua aprovação registrada — por você" | aprovou ou expirou? |
| Rede | "69 oportunidades na Central de Inteligência" | o Decidir diz 39 e a "Central de Inteligência" não existe mais |
| Encartes | "1 no ar" e encarte "No ar" com validade "até 04/10" | venceu há 16 dias |
| Assinatura | "Plano Profissional **Ativa**" e logo abaixo "Cancelada" | dois status |
| Planos | "Avisos da conta: seu teste do Essencial começou… termina em 10/10" | aviso velho, de outro plano |
| Perguntar | "Nada é estimado" | o Início marca três números como "estimado" |

Para o leigo, um número errado derruba a confiança em todos os outros.

### 3.3 "Mapa" quer dizer duas coisas
*Prints: 30-dock-mapa, 12-mapa-d*

O primeiro botão da barra se chama **"Mapa"** e abre o menu completo, com o título
**"Mapa da loja"**. Só que existe uma página chamada **"Mapa da loja"** (a planta com
gôndolas). Quem quer ver a planta clica em "Mapa" e cai no menu. Quem quer o menu não sabe
que ele está atrás de "Mapa".

### 3.4 Três ou quatro camadas de navegação na mesma tela
*Prints: 06-pedidos-d, 13-caixas-d, 08-produtos-d, 10-campanhas-d*

Cada tela soma: barra inferior + pílulas de subpágina + "órbita" de botões ao lado do
título + abas + filtros. Muitas vezes elas apontam para o mesmo lugar:

- **Pedidos**: pílulas "Pedidos | Indústrias e distribuidores"; abas "Pedidos |
  Fornecedores"; órbita "Novo pedido / Lista de compras / Sugestões de compra". "Sugestões
  de compra" **leva para outra seção** (Decidir, filtro Comprar).
- **Caixas e agente**: 6 pílulas no topo; órbita "Ver caixas / Chaves do agente / Instalar
  agente", e logo abaixo abas com os mesmos três nomes.
- **Campanhas**: três botões "Nova campanha" na mesma tela (órbita, canto direito e área
  vazia).
- **Produtos**: órbita "Acabando / Vendendo menos / Puxam venda" e pílulas "Puxam venda |
  Todos". O subtítulo diz "Busque um produto", mas a busca só aparece depois de clicar em
  "Todos".

### 3.5 Palavras diferentes para a mesma coisa

| Assunto | Nomes usados nas telas |
|---|---|
| O assistente | Tino, **Copiloto** (Encartes: "Promoção sugerida pelo Copiloto"; Planos: 9 linhas "Copiloto: …"; Conta: pacote "Copiloto Pro"), "Central de Inteligência" |
| Vender com desconto | Campanha, Promoção, Encarte, Oferta, "O que promover" |
| Fornecedores | "Indústrias e distribuidores" (em Comprar), "Vendedores e campanhas" (em Loja), "Fornecedores" (aba em Pedidos), "Quem atende a sua loja" |
| Menu | "Mapa", "Mapa da loja" |

"Vendedores" ainda dá a entender que são os funcionários da loja.

### 3.6 Jargão técnico na frente do dono
*Prints: 14-agente-d, 20-conta-d, 09-contar-d, 35-campanhas-resultado, 06-pedidos-d*

- Agente: **SHA256**, "Versão 1.0.99", "104.31 MB", data "2026-10-19 12:02:48" e "Informe a
  chave da API gerada em Configurações". A chave fica em Caixas › Chaves, não em
  Configurações.
- Conta: "URL da API https://mercadoflow.com".
- Contar estoque: código EAN em cada linha; campo com "0" (o dono não sabe se 0 quer dizer
  "não contei" ou "não tenho").
- Resultado das promoções: "30d / 90d / 180d / 365d", "Pontuação média 0/100",
  "un./dia promo vs. normal".
- Decidir: "Certeza baixa", "tração"; caminho de categoria inteiro ("Bebidas > Espumantes >
  Brasil").
- Pedidos: unidade "Kg" para um biscoito de 90 g.
- Rede: "93.0%" com ponto; Equipe: "matriz".

### 3.7 Páginas vazias ocupando o menu
*Prints: 07-industrias-d, 19-vendedores-d, 10-campanhas-d, 35-campanhas-resultado*

Indústrias e distribuidores ("Ainda nenhum vendedor atende a sua região"), Vendedores e
campanhas ("Nenhum vendedor atende a sua região ainda"), Campanhas (0 / 0 / —) e Resultado
das promoções (0 de 0). São quatro portas que o leigo abre para encontrar nada.

### 3.8 Telas compridas demais e listas repetidas
*Prints: 31a, 31b, 05-clientes-d*

- **No que deu** tem 9.354 px: "Resultado das decisões", depois "Recomendações que você
  decidiu" (lista com e-mail em vez de nome) e depois "Memória da loja" com quase a mesma
  lista, quase tudo "Expirou".
- **Clientes** lista 30 produtos ordenados por "0,4%", "0,3%". Não dá para tirar nenhuma ação
  dessa lista.
- **Início** no celular ocupa seis telas: Decida agora, Como vendeu, Vendas por hora, Onde
  vendeu, Quem puxa, Giro, Dinheiro na loja, Margem no escuro, Clientes e planilhas.
  Várias dessas seções repetem Produtos e Decidir.

### 3.9 Mapa da loja abre como ferramenta de engenheiro
*Prints: 12-mapa-d, 36-mapa-calor*

A manchete promete "Onde a loja mais vende", mas a página abre na aba **Montar**: editor
com selecionar/mover, girar, duplicar, lista de móveis, gerador de corredores, largura e
fundo em metros. O mapa de calor, que responde à manchete, fica na segunda aba.

### 3.10 Ações perigosas ao lado das comuns
*Prints: 13-caixas-d, 11-encartes-d*

Um botão vermelho "Remover" aparece colado no único caixa da loja, logo na tela de quem
tenta religar o caixa. "Excluir" fica ao lado de "Continuar e publicar".

### 3.11 Erros e lentidão em linguagem de máquina
*Prints: 34-produto-detalhe, 33-produtos-todos, 18-integracoes (1ª captura)*

- O produto aberto mostrou **"timeout of 30000ms exceeded"**.
- Integrações mostrou "Não foi possível carregar as integrações" e o carregamento ficou
  girando para sempre.
- Produtos › Todos mostra "0 produtos" enquanto carrega, como se a loja não tivesse
  produtos.

**Causa (backend):** a lista "Produtos › Todos" calcula a tendência de **todos os produtos
da loja numa consulta só**
([AdvancedAnalyticsService.java:520-550](../backend/src/main/java/com/pdv2cloud/service/AdvancedAnalyticsService.java#L520-L550)).
Em produção essa consulta levou **mais de 9 minutos**, e o banco não tem `statement_timeout`.
O pool tem só 8 conexões (`DB_POOL_MAX:8`). Com duas sessões abertas ao mesmo tempo (as
minhas capturas), o pool lotou e outras telas passaram a falhar. Isso aconteceu só durante
a auditoria (17 h), mas mostra que basta o dono e o gerente abrirem Produtos juntos para o
painel travar para os dois.

### 3.12 O celular perde informação
*Prints: 01-inicio-m-top, 40-m-menu*

- A barra inferior vira só ícones (grade, casa, brilho, carrinho, caixa, etiqueta), sem
  nenhum texto.
- O alerta "Agente parado" não aparece.
- Os itens do Decida agora quebram em quatro linhas ("Promoção / sugerida: 15 / …").

---

## 4. Proposta: mudanças visíveis, em ordem de impacto

### A. Início com três blocos e um alerta que manda na tela

1. **Faixa de bloqueio no topo, no lugar da manchete**, sempre que algo impede o sistema de
   funcionar: "Seus caixas não mandam vendas desde 05/10. Os números abaixo são dessa data."
   e o botão **[Religar o caixa]**, que abre o passo a passo já pronto em Caixas. Aparece
   igual no celular. A faixa de assinatura vira um item dentro dela, ou some depois de
   fechada.
2. **"Como a loja está"**: 4 números (vendas, clientes, ticket, itens) **com a data escrita**
   ("Segunda, 05/10") em vez de "Último dia".
3. **"Faça hoje"**: as 3 decisões que mais valem, cada uma em uma linha (frase + R$ +
   botão), e "Ver todas (39)".

Giro, Quem puxa, Onde vendeu, Dinheiro na loja e Margem no escuro vão para **Produtos**.
Meta: Início com no máximo 2 telas de rolagem no celular (hoje são 6).

### B. Uma regra de navegação para todo o painel

- Barra inferior com os destinos **sempre com nome**, inclusive no celular.
- **No máximo um nível de abas por tela.** A órbita ao lado do título sai quando repete as
  abas (Caixas, Pedidos, Produtos, Campanhas). Fica, no máximo, **um botão principal** por
  tela.
- O botão "Mapa" vira **"Menu"**, com ícone ☰. A página da planta passa a se chamar
  **"Planta da loja"**.

### C. Menu menor: de 13 itens para 9

| Hoje | Proposta |
|---|---|
| Início | **Início** |
| Decidir | **Decidir** (Para decidir · No que deu) |
| Pedidos | **Comprar** (Pedidos · Lista · Fornecedores) |
| Indústrias e distribuidores + Vendedores e campanhas | dentro de **Comprar › Fornecedores**; a permissão de receber campanhas vira um interruptor ali. Sem fornecedor na região, a aba some e fica uma linha: "Nenhum fornecedor na sua região ainda" |
| Produtos | **Produtos** (com busca sempre visível) |
| Contar estoque | **Contar estoque** |
| Campanhas + Encartes + Resultado | **Ofertas**: lista de encartes primeiro, resultado dentro de cada encarte |
| Mapa da loja | **Planta da loja**, abrindo no mapa de calor; o editor fica em "Editar planta" |
| Caixas e agente + Integrações (ERP) | **Conexões**: caixas e ERP no mesmo lugar, com o estado de cada um |
| Assinatura e planos + créditos de IA (hoje em Conta) | **Plano e pagamento** |
| Equipe | **Equipe** |
| Conta | **Conta**: perfil, segurança e sair. "Preço na vizinhança" vai para Produtos |

### D. Regras para os números

- **Um cálculo só de "ganho"** para Início, Decidir e o painel da decisão. Se o item mostra
  R$ 156, o total soma R$ 156.
- **Teto de bom senso antes de exibir**: preço da vizinhança 10× maior ou menor que o da
  loja, estoque acima de 365 dias ou ganho maior que a venda mensal do produto não vão para
  o dono. Nesses casos aparece "dado a conferir".
- **Dado parado mostra a data, não "hoje"/"último dia".** Com o agente parado, a variação
  "-93%" não aparece.
- **Status único**: assinatura cancelada mostra "Cancelada — vale até 02/01/2027" (sem
  "Ativa"); encarte vencido vira "Encerrado"; avisos de teste antigo saem.
- Clientes: recompra calculada igual no card e no texto. Se quem volta gasta menos, a
  manchete não diz que ele "sustenta a loja".

### E. Glossário único (vale para telas, backend e Tino)

| Sai | Entra |
|---|---|
| Copiloto, Central de Inteligência | **Tino** |
| Campanha / Promoção (quando é o encarte) | **Oferta** (o que está em promoção) e **Encarte** (a peça publicada) |
| Vendedores, Indústrias e distribuidores | **Fornecedores** |
| Certeza baixa | "Pouca venda para ter certeza" |
| Tração | "Puxa outras vendas" |
| 30d / 90d / 180d | "Último mês / 3 meses / 6 meses" |
| Pontuação 0/100 | "A oferta vendeu mais? Sim / Não / Ainda não dá para saber" |
| Agente | "Programa do caixa" (o nome técnico só aparece no instalador) |

### F. Decidir mais curto

- Cada decisão: **uma frase, um valor, um botão**. O campo "Custo (R$/un.)" vem fechado em
  "Informar custo (opcional)" em vez de 15 campos "0,00".
- **No que deu**: uma lista só, em reais ("Suas decisões trouxeram R$ X"). Itens expirados
  ficam em "Ver antigas". Mostra o nome da pessoa, não o e-mail.

### G. Coisa técnica atrás de "Detalhes técnicos"

SHA256, versão, tamanho, URL da API, EAN e número de série ficam recolhidos. A tela do agente
mostra só: **[Baixar]** → "Abra no computador do caixa" → "Pronto, o caixa aparece aqui".

### H. Erro e espera em português

- Nunca mostrar mensagem crua ("timeout of 30000ms exceeded"). Trocar por: "Demorou mais
  que o normal. [Tentar de novo]".
- "0 produtos" só depois de carregar; antes, esqueleto da lista.
- **Backend:** colocar `statement_timeout` (ex.: 30 s) no pool web; calcular a tendência só
  para a página visível (20–50 produtos) ou guardar o resultado em cache diário; rever o
  tamanho do pool (8).

### I. Ações perigosas longe

"Remover caixa" e "Excluir encarte" vão para um menu "⋯" e pedem confirmação, nunca como
botão vermelho ao lado da ação principal.

---

## 5. Ordem sugerida

| Etapa | O que entra | Esforço |
|---|---|---|
| **1. Rápidas (1–2 dias)** | 3.3 Mapa→Menu; alerta do agente no celular; glossário (E) nos textos; status Ativa/Cancelada e encarte vencido; aviso velho em Planos; mensagens de erro (H); órbitas duplicadas (B); "Remover" no menu "⋯" (I); busca visível em Produtos; Planta abrindo no calor | baixo |
| **2. Backend urgente** | `statement_timeout` + tendência só da página ou em cache (3.11) | baixo/médio |
| **3. Início em 3 blocos** (A) | faixa de bloqueio, números com data, "Faça hoje" | médio |
| **4. Menu de 9 itens** (C) | juntar Fornecedores, Ofertas, Conexões, Plano e pagamento | médio |
| **5. Números coerentes** (D, F) | um cálculo de ganho, teto de bom senso, No que deu em reais | médio/alto |

O menu está em [navigation.ts](../frontend/src/config/navigation.ts); as etapas 1 e 4 começam
por ele.
