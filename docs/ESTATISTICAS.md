# Estatísticas privadas — Strike War Team 2 Beta

Contagem simples e privada, sem anúncios e sem ferramentas de terceiros.

## O que conta

- **Visitas** (total e hoje), **visitantes únicos**, **novos** vs.
  **repetidos** — por um ID anónimo aleatório guardado no browser do
  jogador (`localStorage`); no servidor só fica o hash desse ID.
- **Dispositivo**: telemóvel / tablet / computador.
- **País aproximado**: só se o proxy/CDN enviar header de país
  (`cf-ipcountry` e equivalentes). No Render pode vir "desconhecido" —
  não fazemos lookup de IP.
- **Origem** (host do referrer, ex.: instagram.com) quando existe.
- **Online agora** (ligações Socket.io), pico online, jogadores
  ligados dentro de salas.
- **Salas**: agora / em espera / a jogar / públicas / privadas, salas
  criadas e partidas começadas desde que o servidor acordou.

## Privacidade

- **Nenhum IP é guardado** (nem completo nem parcial) nas estatísticas.
- Sem cookies de rastreio, sem terceiros, sem anúncios.
- O ID anónimo não identifica a pessoa; apagar os dados do browser
  faz o visitante contar como novo outra vez.

## Como ver

1. No Render, definir a variável de ambiente **`STATS_TOKEN`** com um
   segredo longo (mínimo 12 caracteres). Nunca pôr o token no git.
2. Abrir **`https://strike-war-team-2-beta.onrender.com/admin/stats`**,
   colar o token e carregar **Ver** (fica só na sessão desse browser e
   atualiza a cada 30 s).
3. Ou por API: `GET /api/stats` com header
   `Authorization: Bearer <STATS_TOKEN>`.

Sem `STATS_TOKEN` definido, `/api/stats` responde 503 e não mostra
números a ninguém.

## Limite honesto

Os contadores vivem **em memória**. No Render free o serviço dorme sem
tráfego e reinicia em deploys: ao acordar, os números recomeçam do
zero. Servem para perceber "quantos entraram desde que acordou / estão
online agora", não como histórico permanente. Para histórico a sério
seria preciso uma base de dados (fase seguinte, se o jogo crescer).
