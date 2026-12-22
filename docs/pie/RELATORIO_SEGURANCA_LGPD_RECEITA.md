# Relatório de segurança, LGPD e proteção de receita — PIE

**Data:** 22/10/2026 · **Base:** `3e4ca1e` (início) → `94cb791` (produção, migrations até a V108) · **Ambiente de prova:** testes unitários (JUnit/Mockito), 7 testes de RLS com PostgreSQL real no CI e leitura de código; produção em leitura (SELECT, `printenv` comparado por hash, logs). Nenhum ataque foi executado contra produção nem contra terceiros.

Detalhamento com evidência por linha:
- [lotes/seguranca-autorizacao.md](lotes/seguranca-autorizacao.md) — identidade, autorização, rotas públicas, RLS (SEG-xx)
- [lotes/receita.md](lotes/receita.md) — plano → pagamento → autorização → contabilização (REC-xx), decisões D-01…D-08
- [lotes/lgpd-agente-ia.md](lotes/lgpd-agente-ia.md) — mapa de dados pessoais, agente Windows, coletores e IA
- lotes 3 e 4 (`lotes/lote3-*.md`, `lotes/lote4-*.md`) e o [parecer jurídico](juridico/PARECER_LGPD.md) com a minuta do [DPA](juridico/DPA_OPERADOR.md)

Estado de cada ID e commit de publicação: [PLANO_MESTRE_AUDITORIA.md](PLANO_MESTRE_AUDITORIA.md). Este relatório não repete as tabelas de lote; ele resume o que foi comprovado e o que continua aberto.

> Esta auditoria **não** declara a aplicação "segura" nem "adequada à LGPD". O próprio parecer jurídico foi preparado por assistente de IA e precisa de revisão e assinatura de advogado inscrito na OAB.

## 1. Achados verificados pelo coordenador

| ID | Problema | Evidência | Correção | Estado final |
|---|---|---|---|---|
| SEC-A | CSRF: cookie `SameSite=None` em produção, CSRF desligado e 68 POSTs sem corpo JSON (ex.: `/super-admin/crm/dunning/run`) | `SecurityConfig.java`; `application.yml:52`; varredura dos controllers | Padrão `Lax` | CORRIGIDO (`8c434a2`); comportamento do navegador não exercitado |
| SEC-B | Token de conta bloqueada, cancelada ou excluída seguia válido por até 30 dias | `JwtAuthenticationFilter.java:35-49` | Exige `isEnabled()` | CORRIGIDO (`JwtAuthenticationFilterTest`) |
| SEC-C / SEG-03 | Segredo JWT no histórico público do Git | hashes diferentes do contêiner; porta 5432 não publicada | Risco ativo descartado; segredo das sessões trocado no lote 3 | CORRIGIDO |
| SEC-D / SEG-14 | Conta de teste antiga no banco; role `pdv2cloud_app` com login | `SELECT` em produção | Conta desativada; `NOLOGIN` (aprovado) | VERIFICADO EM PRODUÇÃO |
| SEC-E | 8 tabelas com `market_id` sem RLS | `pg_class.relrowsecurity` | V99 | CORRIGIDO; aplicada em produção e provada no CI com PostgreSQL real |

## 2. Situação por tema

### 2.1 Segurança e isolamento
- **Corrigido:** SEG-01 (P0), SEC-A, SEC-B, SEG-02, SEG-04, SEG-05 (revogação por `credentials_changed_at`), SEG-06 (cadastro, entrega e IP fixado com `PinnedHttp`), SEG-07, SEG-08 (2FA opcional para superadmin/ADMIN e token de serviço dos coletores restrito às rotas de catálogo), SEG-09, SEG-10, SEG-11, SEG-12 (segredo no cancelamento do pareamento, servidor e programa do caixa), SEC-E, COL-01, AGT-01, AGT-02, AGT-03/05/06.
- **Prova de isolamento com banco real:** 7 testes de RLS no CI (role sem `BYPASSRLS`; a loja A não lê nem grava linhas de B; sessão sem mercado não vê nada).
- **Aberto:**
  - ativar o 2FA do superadmin (dono);
  - SEG-13/AGT-04: o HMAC da ingestão usa a própria chave e não assina o timestamp;
  - `LlmClient` e `JevClient` sem IP fixado (janela de DNS rebinding);
  - teste do instalador num Windows (AGT-02);
  - TTL de 30 dias do token do superadmin.

### 2.2 Proteção de receita
- **Corrigido:**
  - REC-01 (P0);
  - REC-02 a REC-07;
  - REC-10;
  - D-01 (estorno e contestação retiram créditos não usados e põem a assinatura em atraso);
  - D-02 (sem downgrade com pagamento em aberto);
  - D-04 (sem créditos mensais para conta cancelada ou suspensa; um pagamento não religa a loja desligada pelo superadmin, V101);
  - D-06 (MCP exige `data_export`).
- **Stripe removida** (`7efdba8`), por decisão do dono: só o Asaas. Os dados antigos foram mantidos e nenhuma migration destrutiva foi usada. REC-09 ficou superado.
- **Desistência em 7 dias** (CDC art. 49, V108): vale para a primeira assinatura paga, com estorno integral pelo Asaas. O webhook de estorno posterior é ignorado.
- **Aberto:**
  - REC-11: recurso fora do catálogo sai liberado por padrão;
  - pedido estornado continua `PAID` e é somado nos relatórios de receita de créditos;
  - créditos de IA já liberados não são retirados na desistência (decisão do dono);
  - chargeback revertido não devolve os créditos;
  - primeira retomada real de pausa (REC-06) e primeiro estorno real no Asaas sem acompanhamento.

### 2.3 LGPD
Controlador: FUSE AGENCIA LTDA, CNPJ 42.761.086/0001-15, Guarapuava/PR. Contato: fuseagencia10@gmail.com.

| Tema | Antes | Agora | Fonte |
|---|---|---|---|
| CPF do consumidor (LGPD-01) | Em claro, sem prazo | Mascarado após 5 anos (job das 01:30, V102). O mercado pode mascarar o CPF de um cliente que pedir (S5). | lote3-ret, lote4-priv |
| Retenção (LGPD-05, S4) | Nenhuma | Tokens e convites: 90 dias. WhatsApp e IA: 2 anos. Auditoria: 5 anos, com IP e navegador apagados após 12 meses. | lote3-ret, lote4-priv |
| Exclusão de conta (LGPD-03) | Só por e-mail | Botão no painel e no Bipaê. O acesso é bloqueado na hora, os dados são anonimizados em 30 dias e dá para desistir nesse prazo. As notas ficam, com o CPF mascarado. | lote3-del |
| Acesso e portabilidade (S6) | Não havia | "Baixar meus dados" em JSON, no máximo 1 vez a cada 10 min | lote4-export |
| Políticas e termos (LGPD-02/04) | `[PREENCHER]`; sem política do painel | Política do painel e do agente, termos, política do Bipaê, DPA público em `/contrato-operador` | lote3-pol, lote4-aceite |
| Prova de aceite (S1) | Sem registro | Data, IP, user-agent e versão (V106). Pede novo aceite quando a versão muda. | lote4-aceite |
| Consentimento do WhatsApp (S7) | Data apagada ao desligar | Data, IP, número e versão do texto; revogação guardada (V107) | lote4-priv |
| IA (LGPD-07) | Modelos e provedores de camada gratuita | Só modelos pagos (V104). Groq, Cerebras, NVIDIA NIM e Gemini saíram do catálogo do lojista (V105). OpenRouter roda com `data_collection: deny` e Deepgram com `mip_opt_out`. | lote3-ia, `8cb60bc` |

**Riscos do parecer que continuam abertos:**
- R1 (alta): transferência internacional sem as cláusulas-padrão da ANPD (ação A3, P0);
- R2 (alta): uso do CPF para indicadores de recompra; depende do DPA e do aviso do mercado;
- R3 (alta): faltam o registro das operações, o plano de incidentes e o registro de incidentes (A1, A2);
- R5 e R7 (média): prazo de 5 anos sem instrução do mercado; XML de compra depois da saída do cliente (S3, não feito);
- R10 (baixa): texto livre não varrido na exclusão;
- R12 (baixa): classificação da Play Store.

**Resolvidos no lote 4:** R6 (S4), R8 (S1), R9 (S2) e R11 (Stripe).

**Ações de governança do parecer (§4.1), todas fora do código:** A1 a A10. A mais urgente é A3, junto com a revisão por advogado.

## 3. Proteção de receita — fluxo comprovado

Identidade (JWT, papéis, revogação) → tenant (`TenantAccessFilter` + RLS) → plano (`Entitlements`/`PlanService`) → estado (`AccessPolicy`: TRIAL, ACTIVE, PAST_DUE, RESTRICTED só leitura com HTTP 402, PENDING, SUSPENDED, CANCELLED, EXPIRED) → operação (gates de IA, Confere, MCP, jobs) → contabilização (débitos atômicos de IA e Confere com teto no próprio `UPDATE`; preço sempre do servidor) → estorno (D-01, desistência) → auditoria (`billing_payments`, `audit_logs`, `billing_exceptions`, `subscription_withdrawals`). A matriz de cenários negativos está em [lotes/receita.md](lotes/receita.md) §c.

## 4. Testes negativos executados

Os testes foram unitários, salvo indicação.
- **Isolamento:** tenant com id não canônico → 400. No CI, com PostgreSQL real: a loja A não lê nem grava linhas de B, e sessão sem mercado não vê nada.
- **Sessão e acesso:**
  - token de conta bloqueada ou de usuário excluído → sem sessão;
  - token emitido antes do reset de senha → recusado;
  - 6ª tentativa de 2FA → desafio queimado;
  - superadmin com TOTP não recebe token sem o código;
  - token de serviço dos coletores recusado fora das rotas de catálogo.
- **SSRF e rebinding:**
  - campanha de outro mercado → não encontrada;
  - webhook de parceiro para IP interno → recusado;
  - DNS que muda para `10.0.0.5` → o resolvedor é consultado 1 vez e o IP fica fixo;
  - TLS com nome errado → recusado.
- **Cobrança e plano:**
  - lote MCP com mais de 20 itens → recusado;
  - IA e agentes para conta CANCELLED, SUSPENDED ou EXPIRED → bloqueados;
  - troca para plano menor em atraso → recusada;
  - OVERDUE depois de pago → ignorado;
  - leitura concorrente do Confere com saldo 1 → só uma passa;
  - estorno repetido → sem efeito;
  - desistência fora do prazo ou na renovação → recusada;
  - falha no estorno do Asaas → nada muda.
- **LGPD:**
  - cancelamento de pareamento aprovado sem o segredo → 403;
  - modelo de IA gratuito → recusado e cai no texto do sistema;
  - exclusão com senha errada → nada bloqueado;
  - o export não contém senha, hash, token, TOTP nem chave.

**Não executado:**
- DAST contra um ambiente rodando;
- integração real com o Asaas (é proibido cobrar de verdade);
- teste ponta a ponta da exclusão de conta com PostgreSQL.
