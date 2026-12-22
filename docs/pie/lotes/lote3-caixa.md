# Lote 3 — caixa (PRD-05: ligar o caixa pelo código)

Escopo: só frontend. Backend e programa do caixa foram lidos, sem alteração.

## Conferência do fluxo real (só leitura)

- Backend `AgentPairingController` (`/api/v1/agent-pairing`): `start` (o programa pede um código e recebe o QR com
  `/parear-agente?codigo=XXXX`), `session/{code}` (público), `approve` (dono, gerente ou ADMIN), `claim` (o programa
  busca a chave) e `cancel`. O código tem 8 letras e números (`CODE_LENGTH = 8`, sem 0/O/1/I/L) e vale 15 minutos
  (`app.pairing.ttl-minutes:15`).
- O programa do caixa (`pdv2cloud-config/.../OnboardingWizard.tsx`): abre sozinho no fim da primeira instalação
  (`setup.iss`, `[Run] ... postinstall`). Telas: Bem-vindo (botão "Próximo") → "Conectar conta" (QR Code, texto
  "Aponte a câmera do celular ou digite o código no site:" e o código logo abaixo) → avança sozinho para "Pastas de
  notas" → "Revisão" com o botão "Concluir". Quando vence, mostra "Gerar novo QR Code".
- A chave manual continua existindo no programa: botão "Configurar", campo "API Key". O endereço já vem fixo
  (`https://mercadoflow.com`).

## Correções

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| Passos iguais em todas as telas | Novo componente com os 3 passos (baixar → instalar e abrir → digitar o código que aparece no programa), com o texto da tela real do programa | `frontend/src/components/activation/ConnectCashierSteps.tsx` (novo) | `npm run typecheck` exit 0; `npm run build` exit 0 (built in 59.66s) | Feito |
| Download dentro do app | O passo 3 "Cole a chave" virou "Digite o código". Botões "Baixar o programa do caixa" e "Digitar o código" (`/parear-agente`). A chave ficou em "Avançado: ligar com chave", recolhido | `frontend/src/screens/AgentDownload.tsx` | typecheck e build | Feito |
| Caixas | Abas "Chaves do agente" e "Instalar agente" viraram uma só: "Ligar um caixa", com os 3 passos e os 2 botões. Toda a gestão de chaves (gerar, ver, excluir, endereço e ID do mercado) foi para "Avançado: ligar com chave", recolhido; abre sozinho com `?aba=agente` ou `#chave-manual`. Saiu "Configure a URL da API e a chave". `?aba=ligar` abre a aba direto. Mensagens "PDV" viraram "caixa" | `frontend/src/screens/PDVs.tsx` | typecheck e build | Feito |
| Conta | "Endereço do MercadoFlow (URL da API)" saiu da frente: fica em "Avançado" recolhido. Linha nova "Ligar um caixa" com o link "Ver os 3 passos" | `frontend/src/screens/Settings.tsx` | typecheck e build | Feito |
| Download público | Título e texto sem "XML", "PDV" e "MercadoFlow Agent". "Como ligar o caixa" com os mesmos 3 passos. "Atualizar status" virou "Digitar o código"; com erro aparece "Tentar de novo". A chave ficou num "Avançado" recolhido | `frontend/src/screens/PublicAgentDownload.tsx` | typecheck e build | Feito |
| Tela do código | Textos batem com o programa: "código de 8 letras e números" logo abaixo do QR, "Gerar novo QR Code" quando vence, "Concluir" no fim. Link "Baixar o programa do caixa" para quem não instalou. Botão "Ligar este caixa" | `frontend/src/screens/AgentPairing.tsx` | typecheck e build | Feito |

## Pendências

- Não rodei com o backend e o programa do caixa de verdade (sem Docker local): falta um teste de ponta a ponta com o
  instalador.
- Só dono, gerente e ADMIN aprovam o código (`@PreAuthorize`). Outro papel vê o erro do servidor na hora de nomear o
  caixa. Avisar isso antes é parte da PRD-06.
- O programa do caixa ainda mostra "PDV" num rótulo (`OnboardingWizard.tsx:630`), e `Configuration.tsx` tem
  "Configuracao" sem acento e o campo "API Key". Fica fora do escopo (só frontend web). Por isso o "Avançado" cita o
  nome real do campo, "API Key".
- `ConnectionStatus` ainda diz "Instalar o agente". O botão agora leva para "Ligar um caixa".

## Regressão

- `cd frontend && npm run typecheck`: `tsc --noEmit -p .` terminou com exit 0.
- `cd frontend && npm run build`: exit 0, "built in 59.66s". Não abri servidor vite.
- Nenhum commit, push ou branch.
