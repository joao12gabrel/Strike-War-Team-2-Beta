# Deploy grátis no Render — Strike War Team 2 Beta

Um único Web Service (plano **free**) serve tudo na mesma origem HTTPS:

- o jogo construído (`dist/`, incluindo PWA instalável);
- o servidor online (Express + Socket.io): salas públicas/privadas 4v4;
- `GET /healthz` para o health check do Render.

Configuração versionada em [`render.yaml`](../render.yaml) (Blueprint):
região `frankfurt`, build `npm install --include=dev && npm run build`
(Vite + bundle do servidor com esbuild para `dist-server/server.mjs`),
arranque `npm start` (`node dist-server/server.mjs`, sem `tsx` em runtime),
`NODE_ENV=production`, `TRUST_PROXY=1` (rate limits por IP real atrás do
proxy) e `PORT` injetado pelo Render. `CORS_ORIGIN` não é preciso porque
jogo e servidor partilham a origem; só definir se o jogo passar a ser
servido de outro domínio.

## Keep-alive grátis para não dormir

O Render free adormece após ~15 min sem tráfego. Para o manter acordado,
o repositório inclui
[`.github/workflows/keep-alive.yml`](../.github/workflows/keep-alive.yml),
que faz um pedido leve a `GET /healthz` **a cada 10 minutos**.

Depois do primeiro deploy, ativar assim:

1. No GitHub, abrir **Settings → Secrets and variables → Actions →
   Variables → New repository variable**.
2. Criar `APP_URL` com o URL HTTPS real do Render, sem caminho no fim —
   por exemplo `https://strike-war-team-2-beta.onrender.com` (se o Render
   acrescentar um sufixo ao nome, usar o URL exato mostrado no dashboard).
3. Em **Actions → Keep Render awake → Run workflow**, executar uma vez
   manualmente e confirmar que termina com `Keep-alive OK.`

Sem `APP_URL`, o workflow só mostra um aviso e não faz ping a um endereço
presumido. Os agendamentos do GitHub Actions podem atrasar alguns minutos
ou falhar ocasionalmente; se isso acontecer, o primeiro pedido seguinte
acorda o serviço em ~30–60 s.

### Alternativa/redundância: cron-job.org

Também se pode criar uma conta grátis em **cron-job.org** e agendar um
`GET` para `https://<url-real-do-render>/healthz` a cada **10 minutos**.
Pode substituir o GitHub Actions ou servir de redundância. Não é preciso
nenhuma chave nem cabeçalho especial: `/healthz` é público e leve.

### Limite de 750 horas: manter só este serviço free

O plano free inclui **750 horas de instância por mês, partilhadas por
todos os Web Services free do mesmo workspace Render**. Um mês de 31 dias
tem 744 horas, por isso manter **este único serviço** acordado 24/7 cabe
no limite, mas quase sem margem. Não criar um segundo Web Service free
nesse workspace: as horas somam e, ao esgotar as 750 h, o Render pode
suspender os serviços free até ao mês seguinte. Manutenção/reinícios do
Render também podem interromper o serviço mesmo com keep-alive.

## Limites do plano free (honesto)

- Sem keep-alive, o serviço **dorme após ~15 min** sem tráfego; o primeiro
  jogador a abrir espera ~30–60 s enquanto acorda. Depois fica rápido.
- 750 h/mês de instância partilhadas (chega para este serviço acordado,
  desde que seja o único free), 512 MB RAM, CPU partilhada.
- Salas vivem em memória: se o serviço reiniciar, as salas abertas
  desaparecem (os jogadores criam outra). Sem base de dados nesta fase.
- `GEMINI_API_KEY` é opcional (só análise tática); sem ela, jogo e online
  funcionam na mesma.

## Passos para o João (conta + GitHub)

1. **GitHub**: as alterações locais têm de ser commitadas e enviadas para
   `joaogabrieljoao2022-rgb/Strike-war-tiros` (branch `main`) — só com a
   aprovação dele. O Render faz deploy a partir do repositório.
2. **Conta Render**: criar conta grátis em render.com com a conta GitHub
   (sem cartão para o plano free).
3. **Blueprint**: no dashboard, *New → Blueprint*, escolher o repositório
   `Strike-war-tiros`; o Render lê o `render.yaml` e propõe o serviço
   `strike-war-team-2-beta` no plano free.
4. **Variável opcional**: quando pedir `GEMINI_API_KEY`, pode deixar vazia.
5. **Deploy**: confirmar; o primeiro build demora alguns minutos. No fim,
   o jogo fica em `https://strike-war-team-2-beta.onrender.com`
   (se o nome estiver ocupado, o Render acrescenta um sufixo).
6. **Keep-alive**: criar a variável `APP_URL` no GitHub com o URL real do
   Render e executar manualmente **Actions → Keep Render awake** uma vez,
   como explicado acima.
7. **Testar**: abrir o link no telemóvel, jogar contra bots, criar sala
   pública e entrar com outro telemóvel/PC; instalar a PWA a partir daí.

Deploys seguintes: cada push para `main` faz redeploy automático
(`autoDeploy: true`).
