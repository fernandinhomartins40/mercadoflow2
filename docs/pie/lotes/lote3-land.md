# Lote 3 — land (PRD-04: Landing lê o catálogo real de planos)

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| PRD-04 | A Landing deixou de ter planos fixos (Essencial R$ 197 "1 PDV / 1 usuário", Profissional "Até 5 usuários", Rede). Agora lê `GET /api/v1/plans` via `subscriptionService.getPublicPlans()` (o mesmo serviço do Plans.tsx e do Register.tsx). Cada cartão mostra preço (`formatPrice`), limites (os `highlights` que o backend gera dos números do catálogo: lojas/PDVs, usuários, histórico) e recursos ativos (`features` com `featureText`). Mesmo visual de cartão; "Recomendado" no PROFISSIONAL; botão conforme o plano (Começar grátis / Escolher X / Falar com vendas), todos para /register. Grade se adapta a 3 ou 4 planos. Carregando: texto discreto "Carregando planos...". Falha ou lista vazia: cartões somem e fica só "Ver planos" levando ao /register. Subtítulo "Todos incluem 14 dias grátis" trocado por "Comece no plano gratuito, sem cartão de crédito." (o teste é configurável, padrão 7 dias). | frontend/src/screens/Landing.tsx | `npm run typecheck` exit 0; `npm run build` exit 0 (built in 1m 4s) | Feito |

## Pendências
- Outros textos da Landing ainda dizem "14 dias grátis" (botão do hero "Começar grátis por 14 dias" e selo do CTA final "14 dias grátis, sem cartão"), mas o teste vem de `billing_settings.trial_days` (padrão 7). Ficou de fora por estar fora do escopo de preços. Sugestão: trocar por "Comece grátis" ou ler `trialDays` de um endpoint público.
- Não testei no navegador contra a API real (sem backend local); a validação foi só typecheck e build.
