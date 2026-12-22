# Designi: coleta e validação do fluxo

Executado em 7 de novembro de 2026 no workspace Mercado Flow.

## Coleta concluída

- Termos pesquisados: supermercado, encartes de supermercado, ofertas e selo 3D.
- Busca adicional em coleções de supermercado, encartes e ofertas de supermercado.
- 123 candidatos catalogados: 95 composições, 22 selos isolados e 6 itens fora do escopo/ignorados.
- 24 coleções descobertas; 8 visitadas neste recorte inicial.
- 20 referências públicas selecionadas e baixadas, sem erros, conforme o volume escolhido pelo usuário.
- As fontes baixadas têm 11 formatos verticais, 6 quadrados e 3 horizontais. As dimensões reais e a origem de cada uma estão no catálogo.
- Os 20 jobs foram preparados após a conferência dos downloads. A geração desses 20 novos temas ainda está pendente na fila; preparação não equivale a geração.

A coleta é limitada a uma página por consulta, 12 resultados por página e 8 coleções visitadas. O crawler permite ampliar esses limites e retomar downloads. A seleção alterna origens e prefere composições completas para permitir a análise de fundo, decoração e selo. São prévias públicas de referência, não arquivos PSD/ZIP premium. As cópias coletadas conservam marcas e conteúdo originais.

Arquivos locais:

- [Catálogo CSV](../../data/encartes/designi/catalogo.csv)
- [Relatório com links de origem](../../data/encartes/designi/relatorio.md)
- [Visão geral das 20 referências](../../data/encartes/designi/analise/visao-geral-20.jpg)
- [Fila de geração](../../data/encartes/designi/fila-geracao.json)
- [Estado e limites da coleta](../../data/encartes/designi/coleta.json)

## Contrato dos formatos

Dimensões conferidas no código que alimenta o painel Superadmin → Temas de encarte: `frontend/src/features/art-studio/formats.ts`, `backend/src/main/java/com/pdv2cloud/service/art/ArtFormats.java` e tela `SuperAdminArtThemes.tsx`. Não foi concluída uma inspeção visual do painel autenticado: a ferramenta de interface havia bloqueado a sessão de Chrome. A conferência aqui é do código do editor.

| Chave | Destino | Dimensões finais |
|---|---|---|
| story | Celular, Story e status | 1080 × 1920 px |
| post | Feed | 1080 × 1350 px |
| square | Quadrado | 1080 × 1080 px |
| a4 | Impressão A4 | 2480 × 3508 px |
| tv | TV da loja | 1920 × 1080 px |

Os cinco destinos são obrigatórios na skill, qualquer que seja o formato da referência. A decisão vigente é entregar três PNGs completos por destino: fundo estático, uma camada transparente de elementos animáveis e selo 3D. Todos já ficam posicionados e entram em X=0, Y=0, escala 100%, sem montagem por coordenadas. São 15 PNGs. A conferência exige dimensões exatas, não apenas proporção aproximada.

## Piloto completo: Ofertas de Arrasar

Foi localizada a [mesma referência original enviada pelo usuário](https://www.designi.com.br/e894fb93568915bf), ID 13455881. Essa referência adicional foi usada para validar o fluxo e corrigir a primeira entrega; não é contada como um dos 20 novos temas gerados.

[Baixar o pacote simplificado vigente](../../data/encartes/entregas/ofertas-de-arrasar-fundo-elementos-selo-5-formatos.zip).

O pacote contém:

- Cinco pastas, uma para cada formato.
- Em cada pasta, `fundo.png` opaco, incluindo halo/arcos e curva vermelha, que ficam estáticos.
- `elementos.png` transparente com os dois cifrões juntos, já nos lugares corretos, para animação.
- `selo.png` transparente com o selo aprovado já posicionado, sem mudar seu desenho.
- Todos os três PNGs têm o canvas inteiro do destino: em TV, os três são 1920 × 1080, e o mesmo vale para as dimensões dos demais formatos.
- Instrução curta: sobrepor fundo → elementos → selo em zero, preservando as margens transparentes; animar somente elementos.png.

As cinco prévias ficam disponíveis separadamente para conferência, sem acrescentar mais arquivos à montagem. A preparação usa os mesmos gráficos já gerados; a mudança foi no agrupamento estático/animável e no export de canvas completo. Masters recortados e planos permanecem internos. O ZIP anterior de múltiplos objetos fica como histórico, superado pelo pacote simples. O modo de animação/importação da aplicação não foi alterado nesta tarefa.

Durante o teste, o gerador retornou duas bases Post com a proporção errada. A validação as rejeitou; a terceira geração foi exportada e verificada em 1080 × 1350. Isso ficou registrado no histórico, sem trocar a regra de tamanho para aceitar um arquivo errado.

## Execução e validação

[Procedimento e comandos do crawler](../../skills/encartes-fieis/references/designi.md).

```powershell
python skills/encartes-fieis/scripts/designi_crawler.py --output data/encartes/designi --limit 20 --pages 1 --collection-pages 1 --max-collections 8 --per-page 12 --prepare-jobs data/encartes/geracoes/designi-lote-001
```

Usa as consultas públicas do site, respeita a indicação de robots, aplica intervalo entre requisições e suspende em 401/403. Registra origem, licença informada, dimensões, hashes e duplicatas. A geração usa a ferramenta integrada de imagens por meio da skill; não há uma rotina Python com chave de geração ou uma geração oculta em segundo plano.

Validação: 5 testes do crawler e 6 do fluxo em camadas passaram. Também foram conferidos os arquivos reais baixados, a integridade do piloto, as dimensões de 10 bases/prévias e o limite de 25 MB por arquivo. A skill pessoal foi sincronizada com a cópia no projeto.
