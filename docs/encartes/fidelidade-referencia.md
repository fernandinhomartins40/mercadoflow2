# Preferência do usuário: extração fiel dos encartes

Registrada em 7 de novembro de 2026 nesta sessão.

- O objetivo é obter dois arquivos da referência fornecida: fundo limpo e selo 3D separado em PNG com transparência real.
- Preservar o desenho original: tipografia, contorno, proporções, perspectiva, relevo, cores, luzes, composição, posições e escala dos elementos decorativos.
- Não reinterpretar, modernizar, redesenhar nem usar a imagem apenas como inspiração. O usuário exige aparência idêntica à referência.
- Remover produtos, preços, etiquetas, textos informativos, logos, meios de pagamento, QR codes e rodapé. No selo, manter a frase da campanha, incluindo “OFERTAS de ARRASAR” nesta referência.
- Preservar inicialmente o enquadramento e a proporção original. Fazer adaptações aos formatos do editor em etapa separada, sem deformar ou reposicionar silenciosamente o desenho.
- Conferir visualmente os dois arquivos em comparação com a referência e verificar o canal alfa do selo antes de considerá-los prontos.
- As primeiras gerações desta sessão foram rejeitadas: selo com tipografia, proporções e base circular diferentes; fundo com arcos, gradientes e enfeites reposicionados/redimensionados.
- Não enviar as versões rejeitadas à VPS nem cadastrá-las como tema.
- Não prometer identidade pixel a pixel por geração. Áreas ocultas por produtos e textos precisam de reconstrução; preservar pixels originais quando possível e explicar limites reais.

## Atualização: selo aprovado e processo reutilizável

O usuário aprovou explicitamente o último selo gerado (`exec-e1573582-ed6c-4805-a3f4-9a54a4309644.png`, preservado inicialmente como `tentativas-nao-aprovadas/selo-v3.png`), dizendo que “agora ficou perfeito o selo que você gerou”. Essa aprovação supera a reprovação visual anterior do assistente. O nome da pasta histórica não representa o estado atual desse selo. O fundo anterior não foi aprovado.

O exemplo aprovado e o procedimento vigente estão em [skills/encartes-fieis](../../skills/encartes-fieis/SKILL.md). A preferência é analisar cada referência, recortar o selo para orientar a geração e produzir selo e fundo separados com alta fidelidade, inclusive em lotes. Não exigir arquivo em camadas quando uma reconstrução visualmente satisfatória atende ao usuário. O crawler será tratado em pedido futuro.

## Atualização: cinco formatos e camadas para animação

O usuário passou a exigir, para cada referência, cinco bases com dimensões finais exatas: story 1080 × 1920, post 1080 × 1350, square 1080 × 1080, a4 2480 × 3508 e tv 1920 × 1080. A proporção da referência não limita a entrega; adaptar a composição de modo fiel, sem deformar.

O fundo precisa ser decomposto: uma base opaca sem os objetos animáveis, cada elemento decorativo independente em seu próprio PNG transparente e o selo 3D em outro PNG transparente. A quantidade de elementos depende da referência. Entregar posições, escala proporcional, rotação, opacidade e ordem das camadas em cada formato, além de cinco prévias montadas. Os assets separados são a entrega principal; a prévia achatada serve para conferir e para o fluxo atual do editor. A skill prepara esse pacote, mas não implementa o modo de animação na aplicação. Os arquivos já gerados anteriormente permanecem preservados como histórico e não constituem ainda esse pacote novo.

## Decisão vigente: três arquivos por formato, já alinhados

O usuário simplificou a entrega: em cada um dos cinco formatos, gerar `fundo.png` estático, `elementos.png` transparente com os objetos soltos animáveis já nas posições e `selo.png` transparente com o selo já posicionado. Todos os três têm o canvas completo do destino e entram em X=0, Y=0, escala 100%. São 15 PNGs. Não entregar vários objetos pequenos nem exigir montagem por coordenadas ou arraste.

No Ofertas de Arrasar, os arcos/halo e a curva vermelha pertencem ao fundo fixo; os dois cifrões ficam juntos em elementos.png. Apenas elementos.png recebe animação por padrão. Selo fica separado e estático. Essa decisão substitui as instruções históricas de animar todo o fundo ou entregar cada objeto ao usuário separadamente. Masters e planos podem ser usados internamente para produzir os arquivos finais alinhados.
