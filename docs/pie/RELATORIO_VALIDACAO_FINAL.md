# Relatório de validação final — PIE

**Data:** 22/10/2026 (com a medição de 23/10/2026) · **Base:** `3e4ca1e` → `94cb791` em produção · **Situação:** auditoria **concluída dentro do escopo acessível** (protocolo §12). Os bloqueios, riscos e pendências do dono estão abaixo. Isso não significa que tudo funcione, que a aplicação seja segura, que a LGPD esteja resolvida ou que a VPS esteja otimizada.

## 1. Comandos executados e resultados reais

### 1.1 Suíte do backend por lote (`mvn -B test`, cópia limpa, Java 17.0.20, Maven 3.9.9)

| Momento | Testes | Falhas | Ignorados | Observação |
|---|---|---|---|---|
| Linha de base (`3e4ca1e`) | 406 | 0 | 0 | — |
| Lote 1 (`8c434a2`) | 437 | 0 | 0 | +31 unitários |
| Lote 2 (`c8f1a14`) | 463 | 0 | 0 | — |
| Lote 3 (`1f7e54c`) | 549 | 0 | 7 | os 7 são os testes de RLS com Testcontainers |
| `8cb60bc` | 552 | 0 | — | mensagem do commit |
| Lote 4 (`7efdba8`) | 581 | 0 | 7 | — |
| **Final** (`94cb791`) | **582** | **0** | **7** | os 7 ignorados localmente rodam no CI |

No **CI** (Linux com Docker), os testes de RLS com PostgreSQL real passam.

### 1.2 Demais verificações

| Comando | Ambiente | Resultado |
|---|---|---|
| `npm run typecheck` / `npm run build` | local, Node 24 | exit 0 / exit 0 em todos os lotes |
| Playwright (API abortada ou simulada) | local | 82 capturas antes/depois (`evidencias/ux/`); CSS: rotas idênticas pixel a pixel (`evidencias/css/`) |
| `python -I check_config.py` (agente) | local | 9 verificações OK; o agente não tem suíte (`unittest discover` = 0) |
| `bash -n` (deploy-web.sh, backup-daily.sh), `py_compile` (coletores e agente), `docker compose config` | local | ok |
| Ensaio da V99 (`BEGIN … ROLLBACK`, tabelas temporárias) | produção | sintaxe válida; tabelas reais intocadas |
| Ensaio da V103, do anonimizador (20 comandos) e do job de retenção (`EXPLAIN`) | produção, com rollback | válidos |
| Impacto da V101 e da V104 | produção | 0 linhas afetadas |
| Migrations | produção | todas até a V108 aplicadas |
| `deploy/backup-daily.sh` | produção | 459 MB, validado com `pg_restore -l` |

Antes de compilar no Windows foi preciso fixar `project.build.sourceEncoding=UTF-8` no `pom.xml`. O CI em Linux não era afetado.

## 2. Publicação

| Commit | Conteúdo |
|---|---|
| `8c434a2` | Lote 1: segurança, receita, performance e UX (58 arquivos) |
| `c8f1a14` | Lote 2: revogação de JWT, RLS V99, receita, agente e UX (71 arquivos) |
| `1f7e54c` | Lote 3: decisões do dono em segurança, LGPD, receita, produto e operação (130 arquivos) |
| `8cb60bc` | IA do lojista sem Groq, Cerebras, NVIDIA NIM e Gemini (V105); contato fuseagencia10@gmail.com; segredo no cancelamento do pareamento |
| `f18a601` | Bipaê 1.0.1 (versionCode 2) |
| `7efdba8` | Lote 4: aceite registrado (V106), Baixar meus dados, IP da auditoria após 12 meses, CPF de consumidor sob pedido, consentimento do WhatsApp (V107), Stripe removida, desistência em 7 dias (V108) |
| `ebe5f34` | Envio do instalador com 3 tentativas e limite de 45 min; instalador 1.0.104 publicado |
| `ba35db3` | Landing redesenhada |
| `c952666` | Job de reparo de fotos desligado (PERF-11) |
| `2c1a81b` | `SlowRequestLogFilter` (requisições acima de 800 ms) |
| `94cb791` | Landing responsiva de 320 a 1440 px |

**Esta pasta `docs/pie/` não é versionada.** O repositório é público e os relatórios descrevem riscos ainda abertos (SEG-13, transferência internacional, entre outros). Guarde-os em local privado.

## 3. Medidas em produção (antes → depois)

| Medida | Antes | Depois |
|---|---|---|
| Tendência de produto (média) | 287 s | 303 ms |
| Fila de busca de foto (média) | 1.831 ms | 790 ms |
| Tamanho do banco (`VACUUM FULL`) | 4.150 MB | 3.744 MB |
| Visibilidade de `product_enrichments` | 45% | 100% |
| CPU do Postgres com o job de reparo | 91% (~57 s de banco a cada 60 s) | < 1% |
| Backup | só no deploy (RPO até 7 dias) | diário às 03:00 de Brasília, 459 MB |
| Landing em 320 px (altura) | 10.697 px | 9.555 px |

**Não medido:**
- o tempo das telas Início e Comprar depois de desligar o job (antes passava de 30 s);
- o preenchimento de `sales_analytics`;
- a 1ª execução dos jobs de retenção e de exclusão.

## 4. Regressões

- **Encontrada em produção (PERF-11):** o lote 3 corrigiu a configuração do `CatalogImageRepairJob` (PERF-06), e o job, que nunca tinha rodado, passou a varrer os 2,8 GB de `product_enrichments`. Início e Comprar passaram de 30 s. Foi medido em 23/10 e desligado em `c952666`. A CPU do Postgres caiu para menos de 1%. Falta medir as telas de novo.
- **Esperadas e avisadas:**
  - Cookie `Lax`. Integração com cookie vinda de outro domínio deixa de autenticar; nenhuma foi encontrada.
  - Filtro JWT. Lojas bloqueadas perdem a sessão aberta.
  - SEG-05. Trocar senha ou papel derruba as sessões.
  - Tela de aceite. Todo usuário de mercado verá a tela de aceite no próximo acesso (V106).
  - Stripe. Não há mais checkout pela Stripe; sem o Asaas configurado, o checkout responde 400.
  - Coletores. Ligar o TOTP do superadmin antes do token de serviço derrubaria os coletores; o token já foi gerado no deploy.
- **Suíte e build:** nenhuma regressão (582 testes, 0 falhas).

## 5. Riscos residuais

- Jornadas completas e RLS fora das 3 tabelas testadas não foram provadas por execução com banco.
- O 2FA do superadmin existe, mas está desligado. Continuam abertos SEG-13/AGT-04 (HMAC da ingestão sem timestamp assinado) e o IP fixado em `LlmClient`/`JevClient`.
- Transferência internacional sem as cláusulas-padrão da ANPD (parecer R1, alta); faltam o registro das operações e o plano de incidentes (R3).
- Backup diário na mesma VPS. A cópia externa é só a semanal da Hostinger, e a restauração completa não foi testada.
- REC-11. Além disso, os relatórios de receita de créditos ainda somam o pedido estornado.

## 6. Bloqueios

- **Jornadas ponta a ponta e Bipaê no aparelho:** sem backend local com PostgreSQL (Docker local quebrado) e sem emulador; não se usam contas reais.
- **Asaas real:** é proibido cobrar de verdade. Ficam sem teste real a retomada de pausa (REC-06), o estorno D-01 e a desistência em 7 dias.
- **Agente Windows:** sem suíte automatizada e sem Windows limpo para o instalador.

## 7. Pendências que ficam com o dono

1. Credencial da Play Console (`play-service-account.json`) e envio do Bipaê 1.0.1 para revisão.
2. Testar o instalador no Windows (instalação nova e atualização).
3. Cláusulas-padrão da ANPD com os provedores estrangeiros.
4. Revisão das políticas, dos termos e do DPA por advogado com OAB.
5. Ativar o 2FA do superadmin.
6. Novo teste de Início e Comprar depois de desligar o job de reparo.

Decisões tomadas: Stripe abandonada (só Asaas); IA só com modelos pagos; REC-06 aprovado; retenção com prazos longos; CPF mascarado após 5 anos; exclusão de conta em 30 dias; controlador FUSE AGENCIA LTDA (CNPJ 42.761.086/0001-15, Guarapuava/PR); contato fuseagencia10@gmail.com.

## 8. Critérios de aceite (protocolo §12)

| Critério | Situação | Evidência / limite |
|---|---|---|
| Arquitetura e funcionalidades acessíveis inventariadas | Atendido | [INVENTARIO_APLICACAO.md](INVENTARIO_APLICACAO.md): 76 linhas, 69 controllers e 25 jobs na base, com a atualização incremental §0 |
| Cada jornada com estado coerente e evidência ou limitação | Atendido | [MATRIZ_VERIFICACAO.md](MATRIZ_VERIFICACAO.md), com 4 estados; as jornadas ponta a ponta estão marcadas como BLOQUEADO |
| Segurança, LGPD e receita avaliadas | Atendido | [RELATORIO_SEGURANCA_LGPD_RECEITA.md](RELATORIO_SEGURANCA_LGPD_RECEITA.md) e [parecer](juridico/PARECER_LGPD.md); o parecer exige revisão por advogado |
| Testes negativos de autorização e negócio em ambiente autorizado | Atendido | Testes unitários locais e RLS com PostgreSQL real no CI; não houve DAST |
| Infraestrutura medida quando havia acesso, sem números inventados | Atendido | [RELATORIO_PERFORMANCE_VPS.md](RELATORIO_PERFORMANCE_VPS.md) §5; o que não foi medido está declarado (§3) |
| Achados de dados, integrações e regressões registrados | Atendido | PERF-03, BKP-01 e a regressão PERF-11 (§4) |
| Correções seguras implementadas e verificadas; pendências justificadas | Atendido | 11 commits em produção; pendências na §7 e no plano mestre §3 |
| Testes, build e verificações executados e registrados | Atendido | §1: 582 testes, 0 falhas; typecheck e build em exit 0; testes de RLS passando no CI |
| Nenhum segredo ou dado pessoal sensível exposto nos artefatos | Atendido | Segredos comparados só por hash; nenhum valor nos relatórios |
| Riscos residuais, bloqueios e decisões pendentes explícitos | Atendido | §5, §6 e §7 |
