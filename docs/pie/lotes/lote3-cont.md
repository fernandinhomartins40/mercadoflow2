# Lote 3: cont (PRD-09, contagem de estoque na web e no Bipaê)

Só frontend. A API não mudou: a tela usa `GET .../stock-count/suggested`, `GET .../stock-count/lookup` e `POST .../stock-count`, que já existiam.

| Item | Correção | Arquivos | Prova (teste/comando e resultado real) | Estado |
|---|---|---|---|---|
| PRD-09 textos | Os textos ficam num lugar só (`COUNT_TEXT`), com o vocabulário do Bipaê: "Contar estoque", "Bipe o produto e diga quantos tem", "Salvar contagem", "Contados (n)", "Enviado", "Esperando internet", "Produto não está no cadastro", "Tentar de novo". `parseUnits` e `fmtUnits` também são comuns às duas telas | `frontend/src/lib/stockCount.ts` (novo), `frontend/src/screens/StockCount.tsx`, `frontend/src/features/confere/CountScreen.tsx` | `npm run typecheck` com exit 0 | Feito |
| PRD-09 EAN na linha | Na web, o EAN saiu da linha. Agora aparece no tooltip do nome e na foto ampliada ("Código de barras …") | `StockCount.tsx` | leitura de código | Feito |
| PRD-09 leitor USB | Na web entrou um campo "Bipe o produto ou procure pelo nome", que já abre com o cursor nele. Com um código de 6 dígitos ou mais e Enter (o que o leitor USB manda), a tela acha o produto na lista ou o busca no cadastro (`lookup`) e o põe no topo, com o cursor na quantidade. Enter na quantidade devolve o cursor para a busca, pronta para bipar o próximo. Texto que não é código filtra a lista pelo nome. Código que não está no cadastro mostra a mesma mensagem do Bipaê | `StockCount.tsx` | leitura de código (não testei com leitor físico) | Feito |
| PRD-09 estados | **Web:** quando a lista está vazia, o campo de bipar continua na tela. Ao salvar, o botão mostra "Enviando...". Se der erro, aparece a mensagem com "Tentar de novo", tanto no salvar quanto na busca. Ao terminar, aparece "n produtos contados", e "Contar mais" recarrega a lista sem recarregar a página. **Bipaê:** quando não há nada contado, aparece "Nenhum produto contado ainda.". Durante o envio da fila, aparece "Enviando...". Se o envio falhar, aparece um aviso com "Tentar de novo" (a contagem continua guardada no celular). Quando tudo foi enviado, aparece "Tudo enviado". Erro ao buscar o produto agora tem "Tentar de novo" | `StockCount.tsx`, `CountScreen.tsx` | `npm run typecheck` com exit 0; `npm run build` com exit 0 ("built in 43.69s") | Feito |

## Pendências
- Não testei com um leitor USB físico nem com o backend real. Leitores configurados para mandar Tab em vez de Enter não disparam a busca.
- A web continua com um campo só de quantidade (total na loja), e o Bipaê separa prateleira e depósito. O subtítulo da web pede para somar os dois. Separar os campos na web seria uma mudança de layout maior.
- Hoje não existe medida de quantas contagens vêm de cada canal (hipótese do PRD-09).
