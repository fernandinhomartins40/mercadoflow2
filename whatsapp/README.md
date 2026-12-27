# WhatsApp da loja por QR Code

Mantém o WhatsApp de cada loja conectado (como o WhatsApp Web) e envia o que o MercadoFlow manda. Não é um serviço
oficial do WhatsApp: a tela de conexão avisa o dono e pede o aceite.

- `motor/`: programa em Rust que fala o protocolo do WhatsApp, um processo por loja, sem navegador. Baseado na
  biblioteca `whatsapp-rust` (licença MIT).
- `src/session.js`: estado da conexão e travas de envio (limite por dia, contatos novos, espera entre mensagens, pausa
  quando o WhatsApp restringe o número). As travas valem mesmo que o backend peça outra coisa.
- `src/server.js`: API interna. Só o backend acessa, pela rede do Docker, com `WHATSAPP_SERVICE_TOKEN`.

Regras que não podem mudar sem conversa: só mensagem individual, nada em massa; a mesma chave nunca sai duas vezes;
conversa de quem não recebe avisos não é guardada nem registrada.

Testes: `npm test` (usa um motor falso, sem WhatsApp).
