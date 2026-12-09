# Strike War Team 2 Beta — segurança do site/servidor online

Estado: endurecimento aplicado no servidor Express/Socket.io e no cliente.
Isto reduz abuso comum; nenhum jogo web fica "à prova de hackers" em absoluto.

## Salas e identidade

- Salas **privadas** entram por código/convite e não aparecem na lista.
- Salas **públicas** em espera com vagas aparecem no painel (mapa, modo
  Equipas 4v4, jogadores/vagas). Entrar é um **pedido** com token próprio e
  expiração de 90 s; só o anfitrião aceita/recusa. Código de sala pública não
  salta a aceitação. Sala cheia/em jogo sai da lista.
- `memberId` é só identidade pública na sala. A credencial é um **token
  secreto de membro** entregue uma vez ao dono; o servidor guarda apenas o
  hash SHA-256 e exige o token no `room:join` e nas ações REST de membro/
  anfitrião. O token nunca vai no estado da sala nem para o anfitrião quando
  este aceita um convidado.
- Online **sem chat nem voz**: não há eventos de mensagens/áudio entre
  jogadores. O rádio escrito dos bots é local/offline; para falar, Discord ou
  outra app externa.

## Servidor

- Headers: CSP restritiva (sem `frame-ancestors`, para o jogo poder viver
  embutido), `nosniff`, Referrer-Policy, Permissions-Policy com câmara/
  microfone/geolocalização desligados, HSTS em produção HTTPS e
  `Cache-Control: no-store` na API.
- CORS: só mesma origem, localhost ou origens em `CORS_ORIGIN`; origens
  externas não recebem `Access-Control-Allow-Origin`. Socket.io usa a mesma
  política e limite de buffer de 32 KB.
- Payload JSON limitado a 16 KB, erros JSON/payload sem stack, rate limits
  globais e por rota/IP/socket, teto de salas e de salas em espera por IP,
  teto/expiração de pedidos de entrada e um pedido pendente por IP/sala.
- Validação de enums (mapa, dificuldade, abates, camo/personagem/facção),
  nomes sanitizados, lotação 4v4/equipas, movimento/dano/pickups/bots com
  tetos e cadências no servidor.

## Limites honestos

- Dano/acerto e posição continuam cliente-autoritativos dentro de tetos do
  servidor (o servidor limita montantes/velocidade, não prova linha de vista
  nem colisões). Anti-cheat forte exigiria simulação autoritativa no servidor.
- O anfitrião simula os bots da sala; snapshots/abates de bots são validados
  por formato/tetos/cadência, não re-simulados.
- Salas e pedidos vivem em memória: reiniciar o servidor apaga-os. Para
  escala/abuso distribuído seriam precisos store partilhado, WAF/CDN e
  monitorização no hosting.
- A PWA instala a partir do site HTTPS em página de topo (botão INSTALAR APP
  no menu ou menu do Chrome). Dentro de iframe/espaço embutido o browser pode
  não oferecer instalação; aí o botão mostra as instruções.
