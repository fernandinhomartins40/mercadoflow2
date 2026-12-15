# MercadoFlow como serviço: o "departamento de compras e ofertas" do supermercado (com o Avisaê)

Versão 1 · 15/12/2026 · proposta para decisão do dono do produto

---

## 1. Resumo

Hoje o MercadoFlow vende **um painel com inteligência**. A proposta é vender **o trabalho feito**:

- **Comprador.** O pedido sai pronto por fornecedor e chega no WhatsApp do dono, junto com o alerta
  de ruptura e o resumo do dia. O dono responde "sim".
- **Ofertas.** O sistema escolhe os produtos do encarte da semana e desenha o encarte. Depois que o
  dono responde "sim", o encarte é publicado sozinho no WhatsApp, no Instagram e no Facebook, e um
  atendente de IA responde aos clientes da loja.
- **Prova.** O caixa (NFC-e, item a item) mostra quanto cada oferta vendeu a mais. Esse número
  sustenta a parte variável da cobrança.

O WhatsApp, as campanhas e o atendimento ficam no **Avisaê**, um subproduto do MercadoFlow, como o
Bipaê. Ele tem motor próprio de WhatsApp, e a API oficial da
Meta, que já está pronta no código, fica como reserva.

**Por que isso e não mais funcionalidades:** construir software ficou barato, e qualquer interface
se copia em semanas. O que não se copia é o que o MercadoFlow já tem:

- a venda do caixa item a item, sem ninguém digitar;
- as notas de entrada (Confere);
- os preços da região;
- o PDV da casa (Bipaê).

O trabalho agora é **empacotar o que existe em entregas com dia e hora marcados**.

---

## 2. O que o mercado está fazendo

- **"Service-as-Software".** O software deixa de ser a ferramenta que o cliente opera e passa a ser
  quem entrega o resultado. A cobrança muda de "por acesso" para "por resultado"
  ([Bain](https://www.bain.com/insights/will-agentic-ai-disrupt-saas/),
  [Accenture](https://www.accenture.com/us-en/blogs/software-platforms/ai-rewriting-saas-value-equation),
  [The New Stack](https://thenewstack.io/service-as-software-how-ai-agents-are-transforming-saas/?p=22774234)).
  A prática ainda está atrás do discurso: só 18% das empresas de software com IA cobram por
  resultado ([Deloitte](https://www.deloitte.com/us/en/insights/industry/technology/technology-media-and-telecom-predictions/2026/saas-ai-agents.html)).
- **Construir ficou fácil; vender, não.** O consenso de quem faz produto em 2026 é que a vantagem
  saiu da tela e foi para dados próprios, integração profunda e distribuição
  ([Entrepreneur](https://www.entrepreneur.com/business-news/tech/vibe-coding-has-everyone-predicting-the-end-of-saas-heres-the-part-theyre-missing),
  [Indie Hackers](https://www.indiehackers.com/post/vibe-coding-is-quietly-killing-simple-saas-products-the-thing-thats-actually-defensible-isn-t-a-feature-it-s-the-boring-layer-3a785dadf1)).
- **No varejo alimentar brasileiro**, a IA já chegou à operação, com foco em **ruptura, excesso de
  estoque, perdas e preço**
  ([SuperVarejo](https://supervarejo.com.br/tecnologia/inteligencia-artificial-no-supermercado-como-a-tecnologia-reduz-perdas-e-transforma-a-operacao-das-redes)).
  8 em cada 10 supermercados paulistas usam IA em alguma operação
  ([Apas, nov/2025](https://mercadoeconsumo.com.br/21/11/2025/supermercados/oito-em-cada-10-supermercados-paulistas-ja-utilizam-ia-nas-operacoes-aponta-apas/)).

---

## 3. Onde estamos (sem enfeite)

| Fato | Consequência |
|---|---|
| Nenhum supermercado pagante ainda | O maior risco é **vender**, não construir. Toda a proposta serve à primeira venda. |
| Produção: 100% dos produtos sem custo e nenhum com estoque conhecido | Não dá para prometer resultado de **margem**. Dá para medir **venda** (unidades e faturamento). |
| Não há dado de uso real (D-009) | O piloto precisa medir uso desde o primeiro dia. |
| Produto com 14 destinos no menu, "informação, não fluxo" | O serviço chega ao dono **pelo WhatsApp**; o painel vira o lugar de conferir. |
| Canal de WhatsApp pronto ([WhatsAppChannel.java](../backend/src/main/java/com/pdv2cloud/service/ai/agents/WhatsAppChannel.java)), mas na API oficial da Meta | É preciso modelo aprovado e há custo por mensagem. O Avisaê resolve isso. |

---

## 4. A oferta

### 4.1 Dois serviços e um relatório

| | **Comprador** | **Ofertas** |
|---|---|---|
| Problema | Pedido errado, falta na gôndola, dinheiro parado | Encarte que custa caro e ninguém sabe se dá retorno |
| O que o dono recebe | No dia de pedir de cada fornecedor: o pedido sugerido pronto. Todo dia: alerta de ruptura provável e resumo do dia | Toda semana: o encarte pronto, com os produtos escolhidos e o motivo de cada um |
| O que o dono faz | Responde "sim" (vai para o rascunho e segue para o fornecedor) ou ajusta no painel | Responde "sim" e o encarte é publicado sozinho no grupo, no canal, no status, no Instagram e no Facebook |
| Peça que já existe | previsão de demanda, reposição pelo vendido, `SupplierOrder`, detector de anomalia | escolha de produtos (capital parado, sazonal, cesta e halo), gerador de encartes e temas, `PromoEffectivenessService` |
| Peça que o Avisaê traz | conversa individual com o dono | grupos, canais, status, Instagram e Facebook, envio individual com ritmo seguro, atendimento por IA |

**Relatório do mês: "quanto você ganhou com a gente"**, nos números do próprio caixa:
- venda recuperada nos itens que estavam em ruptura;
- venda a mais nos itens do encarte;
- pedidos aprovados e tempo poupado.

### 4.2 Só IA, com o dono no controle

Não há pessoa da equipe revisando. A segurança vem de duas regras que o projeto já segue:

1. **Quem calcula é o sistema; a IA só escreve e conversa.** Nenhum número de pedido ou preço é
   inventado por modelo de linguagem.
2. **Nada sai sem o "sim" do dono:** nem pedido para fornecedor, nem encarte para cliente.

O atendente da loja responde **só** com o que está na base: preço do MercadoFlow, encarte vigente,
horário e entrega. Ele passa a conversa para a loja quando não sabe responder ou quando o cliente
reclama.

### 4.3 A porta de entrada: diagnóstico grátis

A visita de venda não é uma demonstração; é um serviço:

> "Me deixa ler os XMLs dos últimos 90 dias do seu caixa. Em 48 horas eu te mostro, em reais, quanto
> você deixou de vender por falta de produto e quais itens do seu encarte venderam de verdade."

- A carga histórica já não gasta cota (`InvoiceProcessingService`, `quota.historical()`).
- O diagnóstico também gera a **linha de base** de cada loja, que a parte variável da cobrança usa.

### 4.4 Cobrança: fixo + variável

- **Fixo:** mensalidade do serviço (Comprador + Ofertas), acima dos planos de ferramenta (R$ 197 e
  R$ 397), que continuam para quem quer fazer sozinho.
- **Variável:** uma parte da **venda a mais** medida no caixa:
  - **Ofertas:** unidades × preço praticado nos itens do encarte durante a vigência, menos a média
    desses itens nas mesmas semanas antes (linha de base).
  - **Comprador:** venda dos itens que estavam em ruptura provável, depois do aviso, menos o que
    vendiam antes de parar.
- **Teto no variável**, para o dono nunca levar susto na fatura.
- **Margem fica de fora** até haver custo real (Confere ou Bipaê).

> **Hipótese para o piloto, não decisão:** os valores de fixo, percentual e teto saem das três
> primeiras lojas. Medir antes e precificar depois.

---

## 5. Avisaê: WhatsApp, campanhas e atendimento do MercadoFlow

### 5.1 O que é o Avisaê

O **Avisaê** é o subproduto do MercadoFlow que avisa:
- o dono, com pedido, ruptura e encarte para aprovar;
- o cliente da loja, com o encarte e as ofertas;
- e atende quem escreve para a loja.

O Bipaê bipa; o Avisaê avisa.

**Decisão: a estrutura inteira vem para dentro do MercadoFlow, com nome próprio.**
- O código fica numa pasta própria deste repositório (`avisae/`).
- Roda como **mais um contêiner do MercadoFlow** (`mercadoflow-avisae`), na rede interna do Docker,
  como o Bipaê já faz.
- Nenhum nome de origem aparece no produto, nas telas, nas mensagens ou no código novo.

- **Por que copiar o código e não reescrever em Java:** o motor (Rust), o ritmo seguro, o
  atendimento, as conversas, os agendamentos, as redes sociais e o MCP somam meses de ajuste fino.
  Reescrever joga isso fora. Copiado, ele vira parte do MercadoFlow: mesmo repositório, mesmo
  deploy, mesma VPS.
- **Cada supermercado é um usuário do motor.** Cada um tem o próprio WhatsApp, contatos, grupos,
  agendamentos e atendimento. O isolamento entre usuários já existe no código-base.
- **O lojista vê o Avisaê dentro do MercadoFlow.** Ele conecta o WhatsApp lendo o QR Code no painel
  do mercado, e o Avisaê pode ser vendido também como marca própria, como o Bipaê.
- **Fica desligado:** o Estúdio de agentes (logins do Claude e do Antigravity CLI). É ferramenta de
  desenvolvimento, não de supermercado.
- **Divergência daqui para a frente:** a cópia passa a evoluir aqui. As melhorias do código-base que
  interessarem são trazidas de propósito, sem sincronia automática.

### 5.2 Como as peças conversam

```
MercadoFlow (Spring)                               mercadoflow-avisae (Node + motor Rust)   
─────────────────────                              ────────────────────────────────────────
WhatsAppSender ── nova implementação ──────────►  API interna (chave por mercado)
  (aviso de decisão, resumo, pedido)                 envio individual, grupo, canal, status
Encarte aprovado ── publicar ──────────────────►  programados, Instagram, Facebook
Base do atendimento (preço, encarte, horário) ──►  atendimento por IA da loja
            ◄──── webhook assinado (HMAC) ────────  mensagem recebida: "sim", "aprova", "PARAR"
Medição no caixa (NFC-e) ◄─ campaign_products ──   o que foi publicado, onde e quando
```

- **Saída:** o `WhatsAppChannel` já depende só da interface
  `NotificationService.WhatsAppSender`. Uma segunda implementação, que envia pelo motor, troca o
  canal sem mexer nas regras: horário de silêncio, uma vez por decisão, no máximo 3 por rodada.
- **Entrada:** o motor repassa ao backend as mensagens recebidas pelo número do Copiloto, num
  webhook assinado. A mesma regra de hoje vale: "aprova" aprova a última decisão avisada; "PARAR"
  cancela o aceite.
- **Reserva:** a configuração da Cloud API oficial continua no superadmin. Se um número cair, o
  Copiloto pode voltar para a API oficial.

### 5.3 Os canais e quem escolhe

| Público | Canal | Número |
|---|---|---|
| **Dono e equipe** (Copiloto) | conversa individual: pedido, ruptura, resumo, encarte para aprovar | número do MercadoFlow. No cadastro, o dono manda um "oi" e a conversa já nasce aberta |
| **Clientes da loja, a todos** | grupo ou comunidade de ofertas, canal do WhatsApp, status, Instagram, Facebook | número da loja |
| **Clientes da loja, um a um** | envio individual com ritmo seguro (aquecimento, períodos, descanso de 7 dias, pausa no erro 463, "sair") | número da loja, de preferência um número extra só para isso |
| **Quem escreve para a loja** | atendimento por IA | número de atendimento da loja (não manda campanha) |

**A loja escolhe** grupo/canal, individual ou os dois. A tela mostra a diferença em uma linha:

- **Grupo/canal:** chega a todos de uma vez, com quase nenhum risco ao número.
- **Individual:** é mais pessoal, mas sai devagar (dezenas por dia por número) e expõe o número a
  bloqueio.

**O padrão ao ligar é grupo/canal.**

### 5.4 Quem entra nas listas da loja

Só quem aceitou:
- QR Code no caixa e na gôndola;
- link no Instagram;
- quem já conversa com a loja.

O "sair" tira a pessoa de todas as listas na hora (já existe no motor). O CPF da nota **não** vira
telefone de campanha.

---

## 6. O ciclo fechado: o diferencial que ninguém tem

Agência e app de disparo publicam o encarte, mas não sabem o que ele vendeu. O MercadoFlow sabe, item
a item, no caixa.

1. O encarte aprovado grava os seus produtos e a vigência em `campaign_products` (a tabela existe
   desde a V45).
2. A medição passa a ser **por item** (`PromoEffectivenessService`), não pela receita da loja
   inteira. Hoje o `CampaignImpactService` mede a loja inteira, e um feriado contamina o resultado.
3. O resultado vai para o relatório do mês e para a parte variável da cobrança.
4. O que vendeu bem ensina a escolha do próximo encarte (avaliação de resultado, que já roda toda
   segunda-feira).

---

## 7. Riscos

| Risco | Tamanho | O que fazer |
|---|---|---|
| **O motor não oficial descumpre os termos do WhatsApp.** Se o número da loja for bloqueado, o prejuízo é do cliente | alto | grupo/canal como padrão; ritmo seguro sempre ligado; número separado para envio individual; API oficial como reserva do Copiloto; o risco escrito no contrato e na tela de conexão |
| Número do Copiloto (do MercadoFlow) bloqueado deixa todas as lojas sem aviso | alto | dois ou três números em rodízio (o motor já suporta 3 por conta); reserva na API oficial; o painel e as notificações continuam |
| LGPD na lista de clientes da loja | médio | só quem aceitou; "sair" imediato; o CPF da nota nunca vira contato |
| CPU da VPS (limite da Hostinger) com uma sessão por loja | médio | o motor em Rust é leve, mas é preciso medir com 5 sessões antes do piloto; healthcheck de 60 s, como nos outros contêineres |
| Encarte com preço errado chega ao cliente | médio | o preço vem do MercadoFlow; o dono aprova; o atendente só responde com a base |
| Parte variável contestada pelo dono | médio | fórmula simples e escrita no contrato; números conferíveis no painel; teto |
| O Avisaê e o código-base divergindo | baixo | aceito; melhorias trazidas de propósito |

---

## 8. Plano em fases

**Fase 0: vender (antes de qualquer código)**
1. Roteiro do diagnóstico grátis de 90 dias e o modelo do relatório de 48 horas.
2. Lista das primeiras 10 lojas para visitar; meta: **3 lojas piloto**.

**Fase 1: motor dentro do MercadoFlow**
1. Trazer o código-base para `avisae/` e trocar todo nome de origem por Avisaê (telas, mensagens,
   variáveis, guia e MCP); contêiner `mercadoflow-avisae` no `docker-compose.vps.yml`, sem porta
   publicada, com healthcheck de 60 s.
   *Nota técnica (não aparece no produto):* o código-base é o repositório `zapfuselink`
   (multiusuário), mais o que o módulo Campanhas do `fuse-control` acrescentou.
2. Ligação mercado ↔ usuário do motor e chave de API por mercado, guardada cifrada no backend.
3. Tela "Conectar WhatsApp" no painel do mercado (QR Code), com o aviso de risco.
4. Medir a CPU com 5 sessões conectadas.

**Fase 2: Comprador no WhatsApp**
1. `WhatsAppSender` pelo motor, com a Cloud API como reserva.
2. Webhook assinado de mensagens recebidas → "sim", "aprova", "PARAR".
3. O pedido sugerido no dia de pedir de cada fornecedor e o alerta de ruptura provável.

**Fase 3: Ofertas**
1. Encarte da semana com os produtos escolhidos pelo sistema e o motivo de cada um; aprovação por
   WhatsApp.
2. Publicação: grupo/canal/status, individual (se a loja escolher), Instagram e Facebook.
3. Atendimento por IA da loja, com a base alimentada pelo MercadoFlow (preço, encarte, horário).
4. `campaign_products` + medição por item.

**Fase 4: prova e cobrança**
1. Relatório do mês "quanto você ganhou".
2. Cobrança fixo + variável, com teto, no Asaas.
3. Valores definidos pelos números das 3 lojas piloto.

**Depois (com 30+ lojas):** dados anônimos de sell-out e campanhas da indústria
([PROPOSTA-INDUSTRIA.md](PROPOSTA-INDUSTRIA.md), [PROPOSTA-MERCADOFLOW-VENDAS.md](PROPOSTA-MERCADOFLOW-VENDAS.md)).

---

## 9. Decisões

**Tomadas em 15/12/2026:**

| # | Decisão |
|---|---|
| S-1 | O MercadoFlow passa a ser vendido como serviço (Comprador + Ofertas); os planos de ferramenta continuam |
| S-2 | Entrada de venda: diagnóstico grátis de 90 dias |
| S-3 | Só IA, sem revisão humana; nada sai sem o "sim" do dono |
| S-4 | Cobrança fixo + variável, medida no caixa, com teto; margem fora até haver custo real |
| S-5 | WhatsApp, campanhas e atendimento: Avisaê, subproduto do MercadoFlow, com a estrutura inteira do código-base dentro deste repositório e nome próprio |
| S-6 | Encarte ao cliente: a loja escolhe grupo/canal, individual ou os dois (padrão: grupo/canal) |
| S-7 | Comprador e Ofertas lançados juntos |

**Em aberto:**
- Valores do fixo, do percentual e do teto (depois do piloto).
- Número do Copiloto: um número do MercadoFlow para todas as lojas, ou rodízio de dois ou três.
- Nome comercial do serviço.
