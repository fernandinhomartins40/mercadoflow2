# Lote 3 — css (PRD-12: CSS do encarte público e do Bipaê)

Objetivo: o encarte (/encarte/*) e o Bipaê (/confere) abrem no 4G e baixavam o CSS do painel inteiro (296 kB). Agora baixam só um CSS global pequeno. O visual deles e o do painel continuam iguais.

## Números (vite build, tamanhos reais)

| Rota | CSS antes | CSS depois |
|---|---|---|
| /encarte/:slug | index 296,24 kB (gzip 49,04) | index 84,81 kB (gzip 15,95) |
| /confere/* (Bipaê) | index 296,24 + ConfereApp 4,38 = 300,6 kB (gzip 50,36) | index 84,81 + ConfereApp 10,67 = 95,5 kB (gzip 18,83) |
| Painel (/app, /login, landing etc.) | index 296,24 + Layout 10,17 | index 84,81 + PanelStyles 218,08 (gzip 34,17) + Layout 10,17 |

Arquivos que o navegador realmente baixou em cada rota (Playwright): `docs/pie/evidencias/css/css-carregado-antes.json` e `css-carregado-depois.json`. O index.html referencia só `index-*.css`; `PanelStyles-*.css` só chega nas rotas do painel.

No gzip, o encarte caiu de 49 kB para 16 kB (-67%) e o Bipaê de 50 kB para 19 kB (-63%). O painel baixa 0,2 kB a mais no total (o @property do Tailwind se repete) e o CSS dele passa a vir em dois arquivos.

## O que mudou

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| CSS global enxuto | `tailwind.css` ficou só com Tailwind + @theme + @layer base. Os componentes do painel (≈8.800 linhas) foram para `styles/panel.css`, que usa `@reference "../tailwind.css"` para o @apply | `frontend/src/tailwind.css`, `frontend/src/styles/panel.css` (novo) | build: index 84,81 kB | Feito |
| Base comum do Flow no global | Tokens `:root` do Flow, barras de rolagem (incluem `html`), `.fx-btn` base e os diálogos (`DialogHost` aparece em todas as rotas) foram para `styles/flow-core.css`, importado no main. O resto do Flow continua em `flow.css` | `frontend/src/styles/flow-core.css` (novo), `frontend/src/styles/flow.css`, `frontend/src/main.tsx` | Nenhuma regra de `liquid-glass.css` nem dos componentes do painel mexe em `fx-*` (busca nos três arquivos), então a nova ordem não muda a cascata | Feito |
| CSS do painel em lazy | Rota-pai sem caminho `<Route element={<PanelStyles />}>` em volta de todas as rotas, menos encarte e Bipaê. `PanelStyles` importa `panel-bundle.css`, que junta panel → liquid-glass → flow num arquivo só para manter a ordem de antes | `frontend/src/styles/PanelStyles.tsx` (novo), `frontend/src/styles/panel-bundle.css` (novo), `frontend/src/App.tsx` | Rotas do painel carregam index + PanelStyles + Layout (json acima) | Feito |
| Bipaê com o vidro | `ConfereApp` importa `liquid-glass.css` (usa lg-canvas, lg-bar, lg-card etc.) | `frontend/src/screens/ConfereApp.tsx` | ConfereApp-*.css 10,67 kB | Feito |
| Import repetido | Removido `import flow.css` de Layout, SuperAdminLayout, IndustryLayout e SellerLayout: as quatro ficam dentro do PanelStyles. Se ficasse, o Vite poria o flow.css num chunk compartilhado carregado antes do resto, e a ordem da cascata mudaria | 4 layouts | build sem `flow` duplicado | Feito |
| Visual igual | Fotos de página inteira antes (build antigo) e depois (build novo), API simulada, 390x844 e 1440x900, comparadas pixel a pixel | scripts em `docs/pie/evidencias/css/scripts/` (shots.mjs, diff.mjs, nav.mjs) | Idênticos: encarte m/d, confere-entrada m/d, confere-inicio m/d, login m/d, painel /app m/d, /app/assinatura m/d. Navegação SPA login→confere e confere→login idêntica antes/depois e idêntica à abertura direta. confere-conta: 2.193 px diferentes só na linha "Excluir minha conta", que outro agente mudou (DeleteAccount), não é CSS | Verificado |
| typecheck e build | — | — | `npm run typecheck` exit 0; `npm run build` exit 0 | OK |

## Pendências e limites
- O fallback "Carregando..." (`PageLoader`, classe `.card`) que aparece na primeira abertura de uma rota do painel, antes de o PanelStyles chegar, perde por um instante a borda e o fundo do `.card` (texto e centralização continuam). Depois da primeira carga fica igual a antes. Não cheguei a fotografar esse instante.
- Os utilitários do Tailwind (64 kB) continuam num CSS só para todas as rotas. Gerar um conjunto só para o encarte e o Bipaê (`source(none)` + `@source`) cortaria uns 40 kB a mais, mas exige um segundo `@import "tailwindcss"` no painel e cuidado com a ordem das camadas. Ficou para depois.
- O Bipaê ainda baixa o `liquid-glass.css` inteiro (≈6 kB dos 10,67 do ConfereApp).
- Rota pública nova (por exemplo, as telas legais que outro agente está criando) entra por padrão dentro do PanelStyles e recebe o CSS completo. Para ficar leve, ela tem que ser declarada junto do encarte e do Bipaê, fora da rota-pai.
- Não testei o diálogo de confirmação (`fx-dialog`) aberto dentro do Bipaê por foto. As regras dele saíram sem mudança de `flow.css` para `flow-core.css`, que é global.
