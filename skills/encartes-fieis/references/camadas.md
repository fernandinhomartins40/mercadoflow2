# Montagem com objetos independentes

Contrato atual: fundo estático elaborado por formato, selo 3D recortado e um PNG transparente recortado por objeto animável. A exigência antiga de todos os PNGs no canvas inteiro foi substituída pelo feedback do usuário.

O agente monta os cinco formatos pelo MCP, usando os masters em proporção correta. Cada objeto recebe id/nome próprio, centro cx/cy, largura relativa, giro e opacidade. O fundo usa role base e fica parado; cada objeto animável é uma camada element independente; o selo também pode ser element com parado:true. Não duplicar o mesmo selo como camada e como selo global.

Começar por guia_de_criacao, consultar tema existente e registrar snapshot antes da alteração. montar_formato aceita base opaca exata, elementos e áreas. Enviar objetos separadamente; não importar elementos.png agregado. Para ajustes de posição, usar ajustar_elemento sem reenviar arquivos. Não recortar o master de um objeto que contém outro elemento: voltar aos masters individuais preservados.

Dimensionar selo e logo visualmente por campanha e formato. Em TV, uma coluna lateral de campanha pode dar mais presença e deixar os produtos amplos. Não impor a mesma altura de cabeçalho a toda referência. Definir produtos, logo, rodapé e selo com x/y/w/h normalizados e margem de segurança.

Prévia local pode conter PNGs no canvas inteiro para auditoria, mas os arquivos usados no painel devem ser masters recortados e camadas com transformações. O manifesto registra as posições; o usuário não precisa medir ou arrastar para usar o tema já montado.

Revisar pixels alfa visíveis nas áreas e quadros de animação. Cada objeto precisa ter movimento independente; fundo e selo devem manter posição e escala quando marcados parados. Preservar versões e IDs de tema ao retomar. Não publicar automaticamente.
