# Auditoria dos materiais Bipaê Confere — 21/10/2026

**Resultado: material parcialmente preparado; publicação ainda tem bloqueios.** Revisão do guia, seis imagens, configuração Android, manifesto mesclado de release, política local e fluxos de conta/contagem. Não houve acesso ao Play Console, teste em aparelho, validação da assinatura do AAB ou auditoria completa do backend. Arquivos de terceiros já presentes no Git não foram alterados.

## Materiais gráficos

| Material | Original | Decisão |
|---|---|---|
| Ícone | 512×512, RGB, 15.566 bytes | Identidade legível e consistente. Exportar PNG RGBA de 32 bits, fundo opaco, sem alterar desenho. |
| Banner | 1024×500, RGB | Formato correto. Texto legível, porém repete o ícone em destaque. Mantido como alternativa; nova arte ilustrada solicitada à ferramenta de imagens. |
| 01-abertura | 1170×2532, RGBA | Descartar da ficha: só mostra carregamento. |
| 02-entrada | 1170×2532, RGBA | Aproveitável como imagem secundária. Mostra login; não demonstra função principal. |
| 03-inicio | 1170×2532, RGBA | Refazer: texto selecionado, nome de loja cuja autorização não foi comprovada e lista vazia. |
| 04-contar | 1170×2532, RGBA | Aproveitável como imagem secundária, mas falta produto e quantidade. |

Os quatro prints originais têm proporção 2,164:1, acima do máximo 2:1, e canal alfa. `preparar-exports.py` cria cópias RGB 1080×1920 das duas capturas aproveitáveis, com margens laterais e conteúdo integral. São capturas reais redimensionadas, sem telas inventadas. Atendem ao mínimo técnico de duas imagens, mas **não constituem a apresentação final recomendada**.

Para uma ficha convincente, capturar em conta de demonstração, nesta ordem:

1. Conferência de nota com produtos, fotos e quantidades, sem dados fiscais reais.
2. Produto encontrado em Contar: foto, venda diária, última contagem e campos prateleira/depósito.
3. Contagem salva e histórico; confirmar o resultado no servidor antes da captura.
4. Início com notas de demonstração, sem seleção de texto.
5. Opcional: fila offline, somente após testar perda e recuperação de conexão.

Preferir aparelho/emulador configurado em 1080×1920. Não usar imagens geradas por IA como prova da interface. Não fabricar telas de funções ainda não testadas. Não publicar nome, e-mail, CNPJ, chave de nota, certificado ou dados de cliente sem autorização.

Obrigatório para ficha de celular: ícone 512×512 PNG 32 bits até 1 MB; banner 1024×500 JPEG/PNG RGB sem alfa; pelo menos duas capturas JPEG/PNG RGB, lados entre 320 e 3840 e proporção máxima 2:1. Para formatos de recomendação, usar pelo menos quatro capturas com resolução mínima de 1080 e proporção 9:16/16:9. Vídeo é opcional; capturas de tablet/TV/Wear dependem dos dispositivos efetivamente distribuídos. Não gerar formatos de aparelhos que o app não atende.

## Bloqueios e verificações pendentes

- **API alvo:** `frontend/android/variables.gradle` usa compile/target 35. A regra vigente exige API 36 para novos apps/atualizações desde 31/08/2026; existe extensão até 01/11/2026 quando concedida. Migrar, testar e gerar outro AAB. Alterar só o número sem validar compatibilidade não resolve. Não presumir que o arquivo existente já atende.
- **Privacidade:** política local ainda contém razão social, CNPJ, endereço, responsável, provedor/país e prazos com `[PREENCHER]`. Confirmar valores reais, operação de atendimento e retenção. Não inventar esses dados. Confirmar que a página pública abre sem login, com HTTPS e o mesmo conteúdo; a ferramenta de navegação não conseguiu acessá-la nesta revisão, o que não prova indisponibilidade.
- **Privacidade e exclusão dentro do app:** `AccountScreen.tsx` não oferece links explícitos para política e solicitação de exclusão. Como há criação de conta, incluir caminhos descobríveis no app e fora dele. O e-mail na política externa pode servir como solicitação, desde que operacional; não basta deixar a instrução apenas no guia.
- **Conta revisora:** criar conta exclusiva com produtos, notas e saldo suficientes, sem expiração/OTP que bloqueie o revisor. Confirmar código realmente cadastrado e descrever como reproduzir os dois fluxos. Não colocar senha no repositório.
- **Testes funcionais:** leitor nativo de DANFE e EAN, erro de código inexistente, contagem salva ponta a ponta, reabertura, fila offline, reconexão e ausência de duplicidade. O fluxo atual consulta o produto no servidor; não prometer busca de produtos novos sem internet. A fila mantém até 300 registros locais e conserva registros enviados, ao contrário da promessa de remoção imediata da política. Rever essas afirmações antes de publicar.
- **Pagamentos:** a rota de créditos é redirecionada no nativo e o botão correspondente em Home é ocultado. Ainda verificar todos os links (inclusive divulgação MercadoFlow), cadastro e mensagens de saldo esgotado em aparelho: não podem conduzir à compra externa em desconformidade com o programa aplicável. Ocultar um botão não comprova conformidade de todo o fluxo.
- **AAB:** existe `C:/Users/fusea/.bipae/bipae-1.0.0.aab` com 15.505.568 bytes. Existência não comprova assinatura, SDK alvo ou aprovação. Validar no App Bundle Explorer, relatório de pré-lançamento e suporte a páginas de memória de 16 KB das bibliotecas nativas, se presentes. Não alterar a chave. Fazer backup privado fora do Git.
- **Console:** identidade/contatos do desenvolvedor verificados, categoria Empresas, países/dispositivos, preço de download, classificação IARC, público-alvo e declarações de anúncios, acesso, dados e demais formulários exigidos pelo Console. Resultado IARC não pode ser garantido antes do questionário.
- **Teste fechado:** conta pessoal criada após 13/11/2023 precisa de 12 participantes inscritos continuamente durante 14 dias e posterior solicitação de acesso à produção; completar os dias não libera produção automaticamente.

## Segurança dos dados: não copiar a tabela antiga sem revisão

O manifesto principal declara INTERNET, mas o **mesclado de release** também inclui VIBRATE, ACCESS_NETWORK_STATE e permissão interna de receptor. Portanto, “só INTERNET” no guia estava incorreto. Não encontrei CAMERA no manifesto mesclado revisado. Ausência de CAMERA não implica ausência de telemetria.

O Google documenta coleta de informações técnicas, métricas, eventos e identificadores de instalação nos SDKs ML Kit, incluindo o code scanner. Mapear a versão efetiva e cada campo para as categorias do formulário; rever identificadores do dispositivo/outros IDs, diagnósticos e interações. Não manter a instrução genérica “não marque identificadores”. A versão documentada é a mais recente; confirmar dependências do AAB final.

Também revisar: identificador da conta (IDs de usuário), nome/e-mail, documentos fiscais/A1, atividade de conferência/contagem, dados financeiros e quaisquer logs/SDKs. Cobrança no site não deve ser automaticamente atribuída ao binário Android: considerar o escopo real e a conta/serviço associado. “Compartilhado” tem exceções para operadores que atuam em nome do desenvolvedor e para ações iniciadas pelo usuário; Stripe, Asaas, hospedagem, Sefaz e Meu Danfe precisam ser classificados conforme contratos e fluxo, sem marcar todos automaticamente como compartilhamento. Não há aprovação da declaração de dados nesta auditoria.

## Textos e entrega

`textos-loja-pt-BR.md` contém versão revisada da ficha. `upload/` reúne cópias exportadas com formato técnico adequado e a alternativa de banner quando concluída. Os dois prints atuais devem ser complementados/substituídos por capturas funcionais antes da ficha final. `prompts-imagens.md` registra a geração. Arquivos de conta revisora e informações jurídicas dependem de dados reais do responsável.

## Fontes oficiais consultadas

- [Recursos gráficos e capturas](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)
- [API alvo](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)
- [Exclusão de conta](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
- [Segurança dos dados](https://support.google.com/googleplay/android-developer/answer/10787469?hl=pt-BR)
- [Dados dos SDKs ML Kit](https://developers.google.com/ml-kit/android-data-disclosure)
- [Leitor Google](https://developers.google.com/ml-kit/vision/barcode-scanning/code-scanner)
- [Pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en)
- [Teste de contas pessoais](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
