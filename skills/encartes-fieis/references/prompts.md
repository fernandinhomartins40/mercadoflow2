# Prompts profissionais

Usar a ferramenta integrada image_gen, com originais locais vistos antes. Salvar o prompt literal, arquivo bruto, referências e resultado da revisão. Não reenviar uma tentativa ruim como referência junto de outra campanha.

## Fundo estático por formato

“Use case: precise-object-edit / ads-marketing. Authoritative reference: original flyer, inspected in full. Create a professionally art-directed static background for {formato}, exact aspect {largura}:{altura}. Preserve {cores, materiais, textura, iluminação, arcos e curvas identificados}. Rich layered depth, designed edges and coherent light, not a flat generic gradient. Keep the product region low-contrast and readable. Remove campaign emblem and all its integral backing, products, prices, logos, QR, information and watermark. Remove these floating ornaments into separate layers: {objetos}. No ghost lettering or fragments of removed products. No unrelated new objects. Opaque edge to edge; one image in the requested aspect.”

Post exige 4:5, TV 16:9, story 9:16, square 1:1 e A4 2480:3508. Conferir dimensões reais; exportar com escala uniforme somente se divergência até 0,5%. Em proporção incorreta, corrigir a geração. Reforçar textura e luz observadas sem duplicar o suporte do selo no fundo.

## Objetos individuais

“Use case: background-extraction. Isolate ONLY {objeto específico} from the inspected reference. Preserve silhouette, proportions, perspective, materials, highlights, integral shadow and intentional blur. Real transparent alpha, closely cropped around the complete object with minimal clear padding. No campaign emblem, background, products, prices, text or other ornaments.”

Gerar um master por objeto distinto; cada ocorrência é uma camada nomeada no MCP. Reutilizar um master idêntico com posições diferentes quando fizer sentido. Não reunir objetos no único PNG animável do tema.

## Selo 3D existente

“Use case: background-extraction / precise-object-edit. The inspected original crop is authoritative. Isolate and restore the SAME 3D emblem, exact wording {texto}. Preserve {letras, contorno, materiais, luz e componentes integrados}. Remove overlapping products or information and reconstruct only justified hidden geometry. Genuine dimensional depth, no generic redesign. Real transparent alpha, close crop around the emblem with minimal padding. No full-size flyer canvas, no matte or checkerboard.”

## Referência sem selo localizado

Reexaminar a imagem inteira ampliada, incluindo cantos e laterais. Se ainda houver apenas título plano, documentar a condição e gerar uma adaptação obrigatoriamente 3D:

“Create a dimensional 3D campaign emblem with exact wording {texto}, preserving the reference campaign palette and personality. Clear extruded depth, beveled faces, coherent glossy/matte/metallic materials, highlights and integral shadows. Not flat typography, not a flat text cutout. A compact cohesive emblem on real transparent alpha, closely cropped, no products or information.”

Nunca apresentar texto plano como selo final. Comparar escrita e proporções antes de enviar. Preservar selos aprovados e reutilizá-los sem gerar de novo só para mudar tamanho ou posição.
