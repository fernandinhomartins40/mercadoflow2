# Lote 3: "del" (LGPD-03, Excluir minha conta)

Item de origem: LGPD-03 em `docs/pie/lotes/lgpd-agente-ia.md` (a exclusão era só por e-mail; a Play Store exige que ela seja feita no app).
Decisão do dono (22/10/2026): o acesso é bloqueado na hora; após 30 dias os dados pessoais são apagados ou anonimizados; dá para desistir nesse prazo; as notas fiscais ficam, com os dados pessoais anonimizados.

## Correções

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| LGPD-03a: pedido de exclusão | `POST /api/v1/me/account-deletion` exige a senha atual. Grava o pedido (`scheduled_for` = agora + 30 dias), faz `is_active=false` e `credentials_changed_at=now()` (as sessões caem, SEG-05), cancela pedidos de titularidade pendentes e manda e-mail de confirmação pelo `EmailService` (se o e-mail não estiver configurado, o pedido vale do mesmo jeito). `GET` devolve o estado. | `service/account/AccountDeletionService.java`, `controller/AccountDeletionController.java`, `db/migration/V103__account_deletion_requests.sql` | `AccountDeletionServiceTest`: senha errada ou vazia recusada sem bloquear nada; membro com a senha certa só bloqueia o próprio usuário (8/8 ok) | Corrigido |
| LGPD-03b: regras de papel | Membro: exclui só o próprio usuário. Dono com outras pessoas **ativas** na rede: recusado, com a orientação de transferir a titularidade (ou desativar as pessoas). Dono sozinho: escopo STORE (rede inteira) e a assinatura é cancelada pelo mesmo fluxo de "Minha assinatura" (Asaas `cancelSubscription` / Stripe no fim do período + `subscriptions.cancel(root, true)` + `recordExit`), sem estorno. Se o Asaas/Stripe falhar, nada é gravado e a pessoa tenta de novo. Contrato negociado (MANUAL) não bloqueia: fica anotado em `subscription_note` para o comercial. | `AccountDeletionService.java` | `donoComOutrasPessoasNaEquipeERecusado`, `donoSozinhoCancelaAAssinaturaSemEstorno` ok | Corrigido |
| LGPD-03c: desistir | `DELETE /api/v1/me/account-deletion` (com sessão) e `POST /api/v1/auth/account-deletion/cancel` (e-mail e senha, pela tela de login, porque o pedido derruba as sessões; liberado no `SecurityConfig` e com o mesmo limite do login no `RateLimitFilter`). No prazo: pedido vira CANCELED e `is_active=true`. Depois do prazo: recusado. No login, senha certa + pedido pendente devolve `state=DELETION_PENDING` com a data, e a tela mostra "Desistir da exclusão". | `AccountDeletionController.java`, `AuthService.java` (bloco do `DisabledException`), `SecurityConfig.java`, `RateLimitFilter.java` | `desistirDentroDoPrazoReativa`, `desistirDepoisDoPrazoNaoReativa`, `desistirPeloLoginExigeSenhaCerta` ok | Corrigido |
| LGPD-03d: job noturno | `AccountDeletionJob` (01:15, `zone = "America/Sao_Paulo"`, `jobs.enabled`). Para cada pedido pendente e vencido: no escopo STORE mascara antes o CPF/CNPJ do destinatário das notas da rede, em lotes e idempotente (se falhar, o pedido continua pendente e volta na noite seguinte); depois o `AccountAnonymizer` trava a linha, confere de novo se o pedido está pendente e vencido e anonimiza numa transação. Um pedido com erro não impede os outros. | `job/AccountDeletionJob.java`, `service/account/AccountAnonymizer.java` | `AccountAnonymizerTest` (5/5): fora do prazo e desistido não mexem em nada; vencido anonimiza com `deleted+<id>@invalid` e marca DONE; a consulta filtra `status='PENDING'` e `scheduled_for <= :now`. `AccountDeletionJobTest` (2/2). `ScheduledCronZoneTest` continua passando. | Corrigido |
| LGPD-03e: painel | Cartão "Excluir minha conta" em Configurações: aviso dos 30 dias (e, para o dono, loja e assinatura), campo de senha, caixa "Entendi" e confirmação. Com pedido pendente, mostra a data e "Desistir da exclusão". Depois do pedido, "Entendi, sair". Login do painel: botão "Desistir da exclusão" quando `state=DELETION_PENDING`. | `components/settings/DeleteAccountCard.tsx`, `screens/Settings.tsx` (2 linhas), `screens/Login.tsx`, `services/accountDeletion.ts` | `npm run typecheck` exit 0; `npm run build` exit 0 ("built in 38.95s") | Corrigido |
| LGPD-03f: Bipaê | A linha "Excluir minha conta e meus dados / Como pedir a exclusão" (que abria a política e mandava escrever um e-mail) virou o botão no app, com a mesma folha de confirmação, estado e "Desistir". Tela de entrada do Bipaê com "Desistir da exclusão". | `features/confere/DeleteAccount.tsx`, `features/confere/AccountScreen.tsx`, `features/confere/Welcome.tsx` | Mesmo typecheck e build acima | Corrigido |

Suíte Java (cópia própria em `scratchpad/del`, `mvn -B -q test`): **549 testes, 3 falhas, 7 ignorados**. As 3 falhas são de `StripeWebhookOrderingTest` (teste novo e ainda não versionado de outro agente; NPE em `this.apiVersion` no `StripeWebhookController`/`StripeService`, que estão sendo editados por esse agente). Nenhuma delas toca no meu código. Os meus 15 testes novos passaram.
**Segunda rodada** (cópia nova, depois que o outro agente terminou): `mvn -B -q test` com exit 0, **549 testes, 0 falhas, 0 erros, 7 ignorados** (soma dos relatórios do surefire).

## Decisão por tabela (job, após 30 dias)

| Tabela / coluna | Decisão | Motivo |
|---|---|---|
| `users` | Mantida a linha. Nome "Conta excluída", e-mail `deleted+<id>@invalid`, senha aleatória, segredo TOTP e códigos de recuperação apagados, inativa, sessões derrubadas | Notas, auditoria e pedidos apontam para o id |
| `password_reset_tokens`, `mfa_challenges` | Apagados | Tokens |
| `ownership_transfers` | Pendentes viram CANCELED | Só ids |
| Colunas de autoria em texto (`*_by`, `actor`, `*email*`, achadas no `information_schema`): `subscription_events.actor_email`, `team_invites.invited_by`, `confere_*`, `ai_*`, `partner_connect_requests.owner_email` etc. | O e-mail antigo vira o anonimizado (comparação sem diferenciar maiúsculas) | Registro de quem fez fica, sem identificar a pessoa |
| `audit_logs` | Mantida (aponta para o usuário anonimizado; IP sai com a retenção de 5 anos) | Trilha de segurança |
| **Escopo STORE (dono sozinho), em todas as lojas da rede:** | | |
| Todos os usuários da rede (inclusive os desativados) | Anonimizados como acima | A conta da loja deixa de existir |
| `markets` | Nome "Loja excluída"; endereço, contato, notas, `account_owner_email`, `branch_label` apagados; inativa. **CNPJ e cidade/UF ficam** | Pessoa jurídica; vínculo das notas e das cobranças |
| `invoices` | **Não apagadas** (fiscal). `cpf_cnpj_destinatario` mascarado (`***.***.***-NN`), com a mesma máscara do `PersonalDataRetentionJob` | Exigência fiscal; o CPF é dado pessoal do consumidor |
| `invoice_items`, `nfe_documents` (XML de compra do mercado), `confere_ledger/orders/checks`, `billing_payments`, `billing_customers`, `ai_wallets/ledger/orders`, `subscriptions`, `subscription_cancel_feedback` | Mantidos como estão | Registros fiscais e financeiros, sem dado pessoal do dono além das colunas de autoria (já tratadas) |
| `network_contracts` | Contato (nome e e-mail) apagado; contrato e valores ficam | Financeiro |
| `customer_profiles`, `market_customer_salts` | Apagados | Perfil pseudonimizado de consumidor; sem o sal, o hash não liga mais a ninguém |
| `ai_whatsapp_messages` | Apagadas | Telefone e conversa |
| `ai_copilot_prefs` | Telefone do WhatsApp apagado; opt-in desligado | Dado pessoal |
| `art_market_brands` | Apagado | Logo, endereço, telefone e WhatsApp da loja |
| `confere_certificates` | Apagado | Certificado A1 e senha cifrados |
| `suppliers` | E-mail e telefone apagados; o fornecedor fica | Contato de vendedor; pedidos apontam para o fornecedor |
| `team_invites`, `app_notifications` | Apagados | E-mails de convidados; avisos |
| `agent_api_keys` | Desativadas | O agente do caixa para de enviar |
| `customer_activities`, `customer_tasks` (CRM interno) | Mantidas, exceto as colunas de autoria | Anotações comerciais sobre a empresa; revisar texto livre caso a caso |

Durante os 30 dias a loja continua ativa (só o acesso das pessoas é bloqueado), para que a desistência devolva tudo como estava. A assinatura é a exceção: ela é cancelada no pedido, para não haver cobrança nova, e não volta sozinha. Ao desistir, a tela diz para assinar de novo em "Minha assinatura".

## Pendências

1. **Teste de integração com Postgres:** a migration V103 e os SQL do anonimizador (nomes de coluna conferidos nas migrations V1, V15, V24, V37, V38, V45, V57, V58, V64, V65, V70, V75) só rodam no CI (Docker local quebrado). Vale um teste Testcontainers ponta a ponta: pedido → job → linhas anonimizadas.
2. **Texto livre:** `audit_logs.details`, `customer_activities` (notas do CRM) e `subscription_cancel_feedback.comment` podem conter nome ou e-mail digitados. Não são varridos.
3. **Backups:** o que está em backup sai pelo ciclo de retenção do backup. Isso precisa ser citado na política (pendência jurídica de LGPD-03).
4. **Reativação do membro sem lugar no plano:** desistir reativa o membro mesmo que o dono tenha ocupado o lugar nesse meio-tempo (não confere `seats`). Caso raro; o dono pode desativar alguém depois.
5. **Avisos durante os 30 dias:** jobs de resumo e cobrança podem ainda mandar e-mail para o dono bloqueado até a anonimização. Filtrar `is_active` nesses envios fica para outro lote.
6. **CNPJ mantido:** quem quiser se cadastrar de novo com o mesmo CNPJ vai receber "CNPJ já cadastrado" e precisará do suporte.
