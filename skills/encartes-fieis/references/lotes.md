# Lotes e retomada

> Documento de operação dos helpers históricos de entrega agregada. Para novos trabalhos, seguir o contrato vigente do SKILL.md: selo 3D recortado, objetos animáveis individuais, fundos elaborados e montagem automática via MCP. Os comandos de deliver abaixo servem somente para reproduzir ou auditar entregas antigas, não como padrão atual.

Requer Python 3.10+ e Pillow. O helper organiza, recorta, exporta e valida; a ferramenta integrada executa as gerações por IA. Para o Designi, usar [coleta](designi.md) antes de preparar.

```powershell
python scripts/encartes.py prepare --input 'C:/Encartes/entrada' --output 'C:/Encartes/saida' --recursive
python scripts/encartes.py crop --job 'C:/Encartes/saida/imagem-HASH' --box 109 58 595 452 --note 'Caixa medida no original deste item'
python scripts/camadas.py plan --job 'C:/Encartes/saida/imagem-HASH' --file 'C:/Encartes/plano.json'

# Registrar e conferir assets de trabalho; repetir para cada destino/componente.
python scripts/encartes.py record --job 'C:/Encartes/saida/imagem-HASH' --asset fundo --format story --file 'C:/caminho/fundo-story.png' --prompt-file 'C:/caminho/prompt.txt'
python scripts/encartes.py record --job 'C:/Encartes/saida/imagem-HASH' --asset elemento --element cifrao --file 'C:/caminho/cifrao-master.png' --prompt-file 'C:/caminho/prompt-cifrao.txt'
python scripts/encartes.py record --job 'C:/Encartes/saida/imagem-HASH' --asset selo --file 'C:/caminho/selo-master.png' --prompt-file 'C:/caminho/prompt-selo.txt'
python scripts/encartes.py review --job 'C:/Encartes/saida/imagem-HASH' --asset selo --attempt 1 --decision approved --reviewer agent --notes 'Texto, desenho, relevo e transparência conferidos'

# A entrega do usuário é exportada somente depois dos assets de trabalho.
python scripts/camadas.py deliver --job 'C:/Encartes/saida/imagem-HASH'
python scripts/camadas.py review-delivery --job 'C:/Encartes/saida/imagem-HASH' --decision approved --reviewer agent --notes 'Cinco formatos: fundo fixo, elementos e selo completos, alinhados em zero'
python scripts/encartes.py summary --output 'C:/Encartes/saida'
```

Repetir os seletores de record em review: fundo exige --format; elemento exige --element; selo é o master compartilhado internamente. Elementos devem existir no plano antes de usar record ou crop --element. --box usa x,y,largura,altura em pixels após orientação EXIF. Nunca assumir coordenadas de outra referência.

Estrutura:
```text
saida/imagem-HASH/
  original.ext
  analise.md
  job.json
  referencias/                recortes e plano interno
  tentativas/                 gerações, prompts, avaliações e procedência
  finais/                     masters de trabalho aprovados; não são o ZIP do usuário
  entrega/versao-NNN/
    story/fundo.png           todos 1080×1920
    story/elementos.png
    story/selo.png
    post/                     os mesmos três nomes, todos 1080×1350
    square/                   os mesmos três nomes, todos 1080×1080
    a4/                       os mesmos três nomes, todos 2480×3508
    tv/                       os mesmos três nomes, todos 1920×1080
    previas/                  uma prévia por destino, fora das pastas dos três PNGs
    LEIA-ME.md
```

Criar o ZIP com apenas story/post/square/a4/tv e a instrução curta. São 15 PNGs. Não incluir os vários masters, JSONs e tentativas no pacote simples. Se for útil, fornecer prévias separadamente.

HASH deriva do conteúdo; duplicatas não criam novos jobs. Repetir prepare preserva fontes e histórico e exclui a própria saída da varredura. Arquivos alterados criam outra referência; imagens animadas exigem selecionar um quadro. Ler job.json antes de retomar; não regenerar selo/objetos aprovados apenas para mudar posição ou tamanho do canvas.

Jobs antigos podem preservar masters aprovados, mas não estão completos sem a entrega dos três PNGs alinhados em cada formato. Alterações no plano invalidam a revisão da entrega. Nunca substituir um PNG aprovado por outro silenciosamente; um novo export usa outra versão. O limite de três gerações aplica-se por asset de trabalho, não por export determinístico. O contador não reinicia ao trocar de agente.

Quando autorizados, agentes recebem jobs exclusivos; o coordenador é o único a preparar a fila e consolidar os resultados. Não compartilhar imagens de uma campanha como referência de outra. Para anexos sem caminho local, não simular prepare com imagem gerada; analisar o anexo e registrar a limitação real.
