# Lote 4 — aceite registrado (S1 do parecer LGPD)

Agente: aceite · Data: 22/10/2026 · Migration: V106

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| 1. Tabela de aceite | `legal_acceptances` (user_id, market_id, document TERMS/PRIVACY/DPA, version, accepted_at, ip, user_agent), índice único (user_id, document, version), RLS `tenant_isolation` no padrão V99/V103 (market_id anulável), grant `select, insert` para `mercadoflow_app` (só inserção, como pede o DPA) | `backend/src/main/resources/db/migration/V106__legal_acceptances.sql` | Sem Postgres local (Docker quebrado); a migration roda no CI com Testcontainers | Feito (validar no CI) |
| 2. Aceite no cadastro | Campo `acceptLegal` no `RegisterRequest` (`@AssertTrue`) e conferência de novo no `AuthService.register(request, ip, userAgent)` (null passa no `@AssertTrue`). Grava TERMS, PRIVACY e DPA na versão vigente com IP (`AuditService.getClientIp`, agora público: X-Real-IP, senão remoteAddr) e user-agent. Tela `/register` e cadastro do Bipaê (`Welcome.tsx`): caixa obrigatória com links; sem marcar, o botão fica desabilitado e o envio é barrado | `RegisterRequest.java`, `AuthService.java`, `AuthController.java`, `AuditService.java`, `service/legal/LegalAcceptanceService.java`, `frontend/src/screens/Register.tsx`, `frontend/src/features/confere/Welcome.tsx`, `frontend/src/services/auth.service.ts` | `LegalAcceptanceTest.cadastroSemAceiteERecusadoSemCriarNada` e `cadastroComAceiteGravaAsTresLinhasDoDonoComAVersaoVigente`: passaram | Feito |
| 2b. DPA só para o dono | `requiredFor`: MARKET_OWNER = TERMS+PRIVACY+DPA; MARKET_MANAGER e ADMIN = TERMS+PRIVACY; SUPER_ADMIN, INDUSTRY_USER, SELLER_USER = nada | `LegalAcceptanceService.java` | `membroDaEquipeNaoAceitaODpa` (2 linhas, sem DPA) e `superadminNaoPrecisaAceitar`: passaram | Feito |
| 3. Versão nova | `LegalAcceptanceService.VERSION = "2026-10-22"` (igual à `LEGAL_VERSION` do front). `/auth/me` traz `legalAcceptanceRequired` (consulta por user_id em runAsSystem, para a troca de filial não esconder o aceite). `POST /api/v1/auth/legal-acceptance` grava o que falta e devolve o /me. Tela de aceite que não fecha (só "Aceitar e continuar" ou "Sair da conta") no `ProtectedRoute` do painel e no `ConfereApp` (Bipaê) | `MeResponse.java`, `UserProfileService.java`, `AuthController.java`, `frontend/src/components/LegalAcceptanceGate.tsx`, `frontend/src/context/AuthContext.tsx`, `frontend/src/App.tsx`, `frontend/src/screens/ConfereApp.tsx` | `versaoAntigaPedeNovoAceiteEAVigenteLibera` e `meDoUsuarioComVersaoAntigaTrazLegalAcceptanceRequired`: passaram | Feito |
| 4. DPA público | Rota pública `/contrato-operador`, fora do `<PanelStyles>` (estilos inline), com o texto da minuta adaptado (sem colchetes nem anexo de implementação), quadro "Versão vigente: 2026-10-22, em vigor desde 22/10/2026" e contato fuseagencia10@gmail.com. Links no rodapé das páginas legais e nos Termos | `frontend/src/screens/legal/ContratoOperador.tsx`, `App.tsx`, `LegalPage.tsx`, `Termos.tsx` | `npm run build`: exit 0 | Feito |
| 5. Testes | 6 testes unitários novos | `backend/src/test/java/com/pdv2cloud/service/legal/LegalAcceptanceTest.java` | `mvn -B -q test` (cópia em scratchpad/aceite): exit 0, **572 testes, 0 falhas, 0 erros, 7 ignorados** (linha de base 552; os outros 14 novos são de outros agentes) | Feito |

Frontend: `npm run typecheck` exit 0; `npm run build` exit 0 (32,95 s).

Observação: a primeira rodada do Maven falhou na compilação de testes por arquivo de outro agente que estava no meio da edição (`StripeWebhookOrderingTest`, `AccountDeletionServiceTest` sem `StripeService`). A segunda rodada passou sem nenhuma mudança minha.

## Pendências

- **Conta criada pelo parceiro da casa** (`PartnerAccountService`) continua usando `AuthService.register(request)` sem aceite registrado (o dono aceitou no app do parceiro, sem IP dele). Sem linha em `legal_acceptances`, esse dono vê a tela de aceite no primeiro login, o que fecha a lacuna.
- **Clientes atuais**: depois do deploy, todo usuário de mercado verá a tela de aceite no próximo acesso (nenhum tem linha na tabela). É o comportamento pedido; avisar o suporte.
- Campos sugeridos no anexo do DPA e **não** implementados (fora do escopo pedido): `content_sha256`, nome/e-mail do representante, contato de privacidade do mercado, e-mail de confirmação do aceite e exibição em Configurações › Conta (Settings.tsx está com outro agente).
- Indústria e vendedor (portais próprios) não passam pela tela de aceite.
- A página `/contrato-operador` publica o texto da minuta; o parecer recomenda revisão por advogado inscrito na OAB antes de valer.
- Mudar `LegalAcceptanceService.VERSION` e `LEGAL_VERSION` sempre juntos (comentário nos dois lugares).
