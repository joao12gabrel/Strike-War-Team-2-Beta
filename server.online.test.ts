// Teste de integração do servidor online (REST + Socket.io).
// Arranca o server.ts real em produção numa porta efémera e joga uma
// sala 4v4 com clientes socket.io: criar, entrar, iniciar, sincronizar
// estado/tiro/dano/morte/respawn e validações anti-abuso.
// Correr: npx tsx --test server.online.test.ts
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { io, type Socket } from 'socket.io-client';

const PORT = 34000 + (process.pid % 900);
const BASE = `http://127.0.0.1:${PORT}`;
let server: ChildProcess;
const sockets: Socket[] = [];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api(path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, json, headers: res.headers };
}

function connect(): Socket {
  const s = io(BASE, { path: '/socket.io/', transports: ['websocket'], reconnection: false });
  sockets.push(s);
  return s;
}

function waitEvent<T = any>(s: Socket, event: string, timeoutMs = 3000, pred: (p: T) => boolean = () => true): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      s.off(event, handler);
      reject(new Error(`timeout à espera de ${event}`));
    }, timeoutMs);
    const handler = (p: T) => {
      if (!pred(p)) return;
      clearTimeout(timer);
      s.off(event, handler);
      resolve(p);
    };
    s.on(event, handler);
  });
}

async function expectNoEvent(s: Socket, event: string, ms: number, pred: (p: any) => boolean = () => true) {
  let got: any = null;
  const handler = (p: any) => {
    if (pred(p)) got = p;
  };
  s.on(event, handler);
  await sleep(ms);
  s.off(event, handler);
  assert.equal(got, null, `não devia receber ${event}: ${JSON.stringify(got)}`);
}

before(async () => {
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: 'production', PORT: String(PORT) };
  delete env.GEMINI_API_KEY;
  server = spawn('./node_modules/.bin/tsx', ['server.ts'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  server.stdout?.on('data', (d) => (log += d));
  server.stderr?.on('data', (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(BASE + '/');
      if (r.ok) return;
    } catch {
      /* ainda a arrancar */
    }
    await sleep(200);
  }
  throw new Error(`servidor não arrancou: ${log}`);
});

after(() => {
  for (const s of sockets) s.disconnect();
  server?.kill('SIGTERM');
});

test('sala 4v4: criar, entrar, iniciar e sincronizar', async () => {
  const created = await api('/api/rooms', { hostName: 'Anfitrião', team: 'blue', fillWithBots: true });
  assert.equal(created.status, 200);
  const code: string = created.json.room.code;
  const hostId: string = created.json.memberId;
  assert.match(code, /^SWT-[A-Z0-9]{4}$/);
  assert.ok(hostId.length >= 20, `memberId deve ter entropia forte, tem ${hostId.length} chars`);

  const hostToken: string = created.json.memberToken;
  assert.ok(hostToken.length >= 32);
  assert.ok(!JSON.stringify(created.json.room).includes(hostToken), 'token não aparece no estado da sala');
  const memberIds = [hostId];
  const memberTokens = [hostToken];
  for (let i = 0; i < 7; i++) {
    const joined = await api(`/api/rooms/${code}/join`, { name: `Jogador${i}` });
    assert.equal(joined.status, 200, JSON.stringify(joined.json));
    memberIds.push(joined.json.memberId);
    memberTokens.push(joined.json.memberToken);
  }
  const ninth = await api(`/api/rooms/${code}/join`, { name: 'Extra' });
  assert.equal(ninth.status, 409, '9.º jogador recusado (4v4)');

  const room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.members.filter((m: any) => m.team === 'blue').length, 4);
  assert.equal(room.members.filter((m: any) => m.team === 'red').length, 4);
  const host = room.members.find((m: any) => m.id === hostId);
  const red = room.members.find((m: any) => m.team === 'red');
  assert.ok(host.isHost);

  // Ligar os 8 por socket e entrar na sala.
  const clients = memberIds.map(() => connect());
  await Promise.all(clients.map((s) => waitEvent(s, 'connect')));
  const allConnected = waitEvent(clients[0], 'room:state', 3000, (r: any) => r.members.every((m: any) => m.connected));
  clients.forEach((s, i) => s.emit('room:join', { code, memberId: memberIds[i], memberToken: memberTokens[i] }));
  await allConnected;

  // Só o anfitrião inicia.
  const redClient = clients[memberIds.indexOf(red.id)];
  redClient.emit('room:start', { code, memberId: red.id });
  await expectNoEvent(clients[0], 'room:started', 350);
  const started = waitEvent(clients[0], 'room:started', 3000, (r: any) => r.status === 'playing');
  clients[0].emit('room:start', { code, memberId: hostId });
  const startRoom = await started;
  const hostSpawn = startRoom.members.find((m: any) => m.id === hostId);
  const redSpawn = startRoom.members.find((m: any) => m.id === red.id);

  // Sincronização de estado: passo pequeno chega ao adversário.
  const stateSeen = waitEvent(redClient, 'player:state', 3000, (p: any) => p.id === hostId);
  clients[0].emit('player:state', {
    seq: 1, x: hostSpawn.x, y: hostSpawn.y, z: hostSpawn.z - 0.4,
    yaw: 0, pitch: 0, crouching: false, sprinting: true, lean: 0, weaponId: 'vk7', reloading: false,
  });
  assert.equal((await stateSeen).z, hostSpawn.z - 0.4);

  // Teleporte recusado.
  clients[0].emit('player:state', {
    seq: 2, x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
    crouching: false, sprinting: false, lean: 0, weaponId: 'vk7', reloading: false,
  });
  await sleep(250);
  let now = (await api(`/api/rooms/${code}`)).json;
  assert.equal(now.members.find((m: any) => m.id === hostId).z, hostSpawn.z - 0.4, 'teleporte não pode ser aceite');

  // Speed-hack em rajada: passos de 2 m a cada 25 ms não podem somar ~10 m.
  let z = hostSpawn.z - 0.4;
  for (let i = 0; i < 5; i++) {
    z -= 2;
    clients[0].emit('player:state', {
      seq: 10 + i, x: hostSpawn.x, y: 0, z, yaw: 0, pitch: 0,
      crouching: false, sprinting: true, lean: 0, weaponId: 'vk7', reloading: false,
    });
    await sleep(25);
  }
  await sleep(250);
  now = (await api(`/api/rooms/${code}`)).json;
  const hostZ = now.members.find((m: any) => m.id === hostId).z;
  assert.ok(hostSpawn.z - hostZ < 6, `rajada de velocidade avançou ${hostSpawn.z - hostZ} m`);

  // Tiro sincronizado.
  const fireSeen = waitEvent(clients[0], 'player:fire', 3000, (p: any) => p.shooterId === red.id);
  redClient.emit('player:fire', {
    weaponId: 'vk7', origin: [redSpawn.x, 1.5, redSpawn.z], dir: [0, 0, 1], timestamp: Date.now(),
  });
  await fireSeen;

  // Dano cliente-autoritativo limitado: claim de 999 no corpo com VK-7 ao
  // longe tem de ser cortado pela fórmula de falloff do servidor.
  const damaged = waitEvent(clients[0], 'player:damaged', 3000, (p: any) => p.targetId === hostId);
  redClient.emit('player:hit', {
    targetId: hostId, damage: 999, headshot: false, weaponLabel: 'VK-7',
    origin: { x: redSpawn.x, y: 1.5, z: redSpawn.z },
  });
  const dmg = await damaged;
  // ~83 m: falloff da VK-7 dá ~16 (+2 de margem), longe dos 999 pedidos
  // e abaixo até do dano de corpo à queima-roupa (23).
  assert.ok(dmg.damage <= 18, `dano VK-7 ao longe devia ser <=18, foi ${dmg.damage}`);
  assert.ok(dmg.hp < 100);

  // Morte + placar, respawn instantâneo recusado, morto não se mexe.
  await sleep(600); // cadência do servidor entre hits do mesmo atacante
  const killed = waitEvent(clients[0], 'player:killed', 3000, (p: any) => p.victimId === hostId);
  redClient.emit('player:hit', {
    targetId: hostId, damage: 999, headshot: true, weaponLabel: 'AWP-X',
    origin: { x: redSpawn.x, y: 1.5, z: redSpawn.z },
  });
  const kill = await killed;
  assert.equal(kill.redScore, 1);

  clients[0].emit('player:respawn', { x: hostSpawn.x, y: hostSpawn.y, z: hostSpawn.z });
  await expectNoEvent(clients[0], 'player:respawned', 400);

  clients[0].emit('player:state', {
    seq: 99, x: hostSpawn.x + 1, y: 0, z: hostZ - 1, yaw: 0, pitch: 0,
    crouching: false, sprinting: false, lean: 0, weaponId: 'vk7', reloading: false,
  });
  await sleep(250);
  now = (await api(`/api/rooms/${code}`)).json;
  assert.equal(now.members.find((m: any) => m.id === hostId).z, hostZ, 'morto não pode mover-se');

  await sleep(2400);
  const respawned = waitEvent(clients[0], 'player:respawned', 3000, (p: any) => p.id === hostId);
  clients[0].emit('player:respawn', { x: hostSpawn.x, y: hostSpawn.y, z: hostSpawn.z });
  assert.equal((await respawned).hp, 100);

  // bot:kill com identidade inválida não mexe no placar; válida mexe.
  clients[0].emit('bot:kill', {
    killerId: 'hacker', killerName: 'X', killerTeam: 'blue', victimName: 'Y',
    victimTeam: 'red', weaponLabel: 'VK-7', headshot: false,
  });
  await sleep(250);
  now = (await api(`/api/rooms/${code}`)).json;
  assert.equal(now.blueScore, 0, 'bot:kill inválido não pode pontuar');
  clients[0].emit('bot:kill', {
    killerId: 'blue_bot_0', killerName: 'RAFA', killerTeam: 'blue', victimName: 'KIKO',
    victimTeam: 'red', weaponLabel: 'VK-7', headshot: false,
  });
  await sleep(250);
  now = (await api(`/api/rooms/${code}`)).json;
  assert.equal(now.blueScore, 1);

  // Duas ligações do mesmo membro: fechar uma não o marca desligado
  // nem transfere o anfitrião.
  const dup = connect();
  await waitEvent(dup, 'connect');
  dup.emit('room:join', { code, memberId: hostId, memberToken: hostToken });
  await sleep(200);
  clients[0].disconnect();
  await sleep(300);
  now = (await api(`/api/rooms/${code}`)).json;
  const hostNow = now.members.find((m: any) => m.id === hostId);
  assert.equal(hostNow.connected, true, 'membro com outra ligação continua ligado');
  assert.equal(hostNow.isHost, true, 'anfitrião não muda enquanto tiver ligação');
  dup.disconnect();
});

test('sem bots: bot:kill do anfitrião não pontua; trocar de membro no mesmo socket não deixa fantasma', async () => {
  const created = await api('/api/rooms', { hostName: 'Solo', team: 'blue', fillWithBots: false });
  const code = created.json.room.code;
  const hostId = created.json.memberId;
  const guest = await api(`/api/rooms/${code}/join`, { name: 'Convidado' });
  const guestId = guest.json.memberId;
  const hostToken = created.json.memberToken;
  const guestToken = guest.json.memberToken;

  const s = connect();
  await waitEvent(s, 'connect');
  s.emit('room:join', { code, memberId: guestId, memberToken: guestToken });
  await sleep(150);
  // Mesmo socket passa a representar o anfitrião: convidado sai do lobby.
  s.emit('room:join', { code, memberId: hostId, memberToken: hostToken });
  await sleep(250);
  let room = (await api(`/api/rooms/${code}`)).json;
  assert.ok(!room.members.some((m: any) => m.id === guestId), 'membro anterior não fica fantasma no lobby');

  const started = waitEvent(s, 'room:started');
  s.emit('room:start', { code, memberId: hostId });
  await started;
  s.emit('bot:kill', {
    killerId: 'blue_bot_0', killerName: 'RAFA', killerTeam: 'blue', victimName: 'KIKO',
    victimTeam: 'red', weaponLabel: 'VK-7', headshot: false,
  });
  await sleep(250);
  room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.blueScore, 0, 'sala sem bots não aceita bot:kill');
  s.disconnect();
});

test('HTTP: API desconhecida 404, headers, tactical-review valida enums sem vazar erro interno', async () => {
  const unknown = await api('/api/nao-existe');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.headers.get('x-powered-by'), null);
  assert.equal(unknown.headers.get('x-content-type-options'), 'nosniff');

  const summary = {
    winner: 'x'.repeat(5000), difficulty: 'inventada', playerKills: 1, playerDeaths: 1,
    playerShotsFired: 10, playerShotsHit: 5, playerHeadshots: 1, playerDamageDealt: 100,
    playerGrenadeKills: 0, blueScore: 25, redScore: 10, durationSec: 120,
  };
  const bad = await api('/api/tactical-review', summary);
  assert.equal(bad.status, 400, 'winner/difficulty inválidos são 400, não vão para a API externa');

  const okShape = await api('/api/tactical-review', { ...summary, winner: 'blue', difficulty: 'tatico' });
  assert.equal(okShape.status, 500, 'sem GEMINI_API_KEY falha');
  assert.ok(!JSON.stringify(okShape.json).includes('GEMINI_API_KEY'), 'erro não vaza detalhe interno');
});


test('salas públicas com aceitação, privadas fora da lista e online sem chat/voz', async () => {
  const privateRoom = await api('/api/rooms', { hostName: 'Privado', visibility: 'private', mapId: 'porto_docas' });
  const publicRoom = await api('/api/rooms', {
    hostName: 'Publico', visibility: 'public', mapId: 'complexo_industrial',
    difficulty: 'veterano', targetKills: 40, fillWithBots: false,
  });
  assert.equal(privateRoom.status, 200);
  assert.equal(publicRoom.status, 200);
  const privateCode = privateRoom.json.room.code;
  const publicCode = publicRoom.json.room.code;
  const hostId = publicRoom.json.memberId;
  const hostToken = publicRoom.json.memberToken;
  assert.equal(publicRoom.json.room.visibility, 'public');
  assert.equal(publicRoom.json.room.mapId, 'complexo_industrial');
  assert.equal(publicRoom.json.room.mode, 'equipas');

  const list = await api('/api/rooms/public');
  assert.equal(list.status, 200);
  const summary = list.json.rooms.find((r: any) => r.code === publicCode);
  assert.ok(summary, 'sala pública com vagas aparece');
  assert.equal(summary.mapId, 'complexo_industrial');
  assert.equal(summary.mode, 'equipas');
  assert.equal(summary.totalPlayers, 1);
  assert.equal(summary.spots, 7);
  assert.ok(!('members' in summary), 'resumo público não expõe membros');
  assert.ok(!list.json.rooms.some((r: any) => r.code === privateCode), 'privada não aparece');

  const direct = await api(`/api/rooms/${publicCode}/join`, { name: 'Saltador' });
  assert.equal(direct.status, 403, 'código público não salta aceitação');
  assert.equal(direct.json.requiresApproval, true);

  // Anfitrião ligado recebe pedidos; token errado não entra nem decide.
  const hostSocket = connect();
  const guestSocket = connect();
  await Promise.all([waitEvent(hostSocket, 'connect'), waitEvent(guestSocket, 'connect')]);
  const badJoin = waitEvent(hostSocket, 'room:error');
  hostSocket.emit('room:join', { code: publicCode, memberId: hostId, memberToken: 'token-errado-comprido-o-suficiente' });
  await badJoin;
  hostSocket.emit('room:join', { code: publicCode, memberId: hostId, memberToken: hostToken });
  await sleep(150);

  const requestSeen = waitEvent(hostSocket, 'room:join_requests', 3000, (p: any) => p.requests.length === 1);
  const request = await api(`/api/rooms/${publicCode}/request-join`, { name: 'Recusado' });
  assert.equal(request.status, 202);
  assert.equal((await requestSeen).requests[0].name, 'RECUSADO');
  const wrongDecision = await api(
    `/api/rooms/${publicCode}/requests/${request.json.requestId}/decision`,
    { memberId: hostId, memberToken: 'errado', accept: true },
  );
  assert.equal(wrongDecision.status, 403);
  const rejected = await api(
    `/api/rooms/${publicCode}/requests/${request.json.requestId}/decision`,
    { memberId: hostId, memberToken: hostToken, accept: false },
  );
  assert.equal(rejected.status, 200);
  const rejectedStatus = await api(
    `/api/rooms/${publicCode}/requests/${request.json.requestId}/status`,
    { requestToken: request.json.requestToken },
  );
  assert.equal(rejectedStatus.json.status, 'rejected');

  // Aceitar cria membro com token secreto próprio e entra por socket.
  const acceptedRequest = await api(`/api/rooms/${publicCode}/request-join`, { name: 'Aceite' });
  assert.equal(acceptedRequest.status, 202);
  const accepted = await api(
    `/api/rooms/${publicCode}/requests/${acceptedRequest.json.requestId}/decision`,
    { memberId: hostId, memberToken: hostToken, accept: true },
  );
  assert.equal(accepted.status, 200);
  assert.ok(!('memberToken' in accepted.json), 'anfitrião não recebe token do convidado');
  const acceptedStatus = await api(
    `/api/rooms/${publicCode}/requests/${acceptedRequest.json.requestId}/status`,
    { requestToken: acceptedRequest.json.requestToken },
  );
  assert.equal(acceptedStatus.json.status, 'accepted');
  assert.ok(acceptedStatus.json.memberToken.length >= 32);
  assert.ok(!JSON.stringify(acceptedStatus.json.room).includes(acceptedStatus.json.memberToken));
  guestSocket.emit('room:join', {
    code: publicCode,
    memberId: acceptedStatus.json.memberId,
    memberToken: acceptedStatus.json.memberToken,
  });
  await sleep(200);
  let roomNow = (await api(`/api/rooms/${publicCode}`)).json;
  assert.equal(roomNow.members.length, 2);
  assert.ok(roomNow.members.every((m: any) => m.connected));

  // Sem chat/voz online: player:radio não é retransmitido.
  (guestSocket as any).emit('player:radio', { text: 'olá' });
  await expectNoEvent(hostSocket, 'player:radio', 300);

  // Privada continua direta por código.
  const privateJoin = await api(`/api/rooms/${privateCode}/join`, { name: 'Convidado' });
  assert.equal(privateJoin.status, 200);
  assert.ok(privateJoin.json.memberToken.length >= 32);

  // Lotação: aceitar até 8 tira a sala da lista e bloqueia novos pedidos.
  // (IP de teste partilhado: cancelar/aceitar liberta o pedido pendente.)
  for (let i = roomNow.members.length; i < 8; i++) {
    const req = await api(`/api/rooms/${publicCode}/request-join`, { name: `Extra${i}` });
    assert.equal(req.status, 202, JSON.stringify(req.json));
    const dec = await api(`/api/rooms/${publicCode}/requests/${req.json.requestId}/decision`, {
      memberId: hostId, memberToken: hostToken, accept: true,
    });
    assert.equal(dec.status, 200, JSON.stringify(dec.json));
  }
  roomNow = (await api(`/api/rooms/${publicCode}`)).json;
  assert.equal(roomNow.members.length, 8);
  assert.equal(roomNow.members.filter((m: any) => m.team === 'blue').length, 4);
  assert.equal(roomNow.members.filter((m: any) => m.team === 'red').length, 4);
  const fullList = await api('/api/rooms/public');
  assert.ok(!fullList.json.rooms.some((r: any) => r.code === publicCode), 'sala cheia sai da lista');
  const fullRequest = await api(`/api/rooms/${publicCode}/request-join`, { name: 'Tarde' });
  assert.equal(fullRequest.status, 409);
  hostSocket.disconnect();
  guestSocket.disconnect();
});

test('segurança HTTP: headers, payload e CORS externo recusado', async () => {
  const res = await fetch(BASE + '/api/rooms/public', { headers: { origin: 'https://evil.example' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  assert.match(res.headers.get('content-security-policy') ?? '', /object-src 'none'/);
  assert.match(res.headers.get('permissions-policy') ?? '', /microphone=\(\)/);
  assert.equal(res.headers.get('cache-control'), 'no-store');

  const big = await fetch(BASE + '/api/rooms', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ hostName: 'x'.repeat(30_000) }),
  });
  assert.equal(big.status, 413);
});

test('personagem personalizado grátis transfere; faca validada (longe recusa, costas mata)', async () => {
  const custom = {
    enabled: true,
    bodyColor: '#12AB34', accentColor: '#ff00aa', faceColor: '#65a30d',
    faceStyle: 'sorriso', bodyStyle: 'robusto', accessory: 'antenas',
  };
  const created = await api('/api/rooms', {
    hostName: 'Alien', team: 'blue', fillWithBots: true,
    characterId: 'alien_zorvax', customAppearance: custom,
  });
  assert.equal(created.status, 200);
  const code = created.json.room.code;
  const hostId = created.json.memberId;
  const hostMember = created.json.room.members.find((m: any) => m.id === hostId);
  assert.equal(hostMember.characterId, 'alien_zorvax');
  assert.equal(hostMember.customAppearance.bodyColor, '#12ab34');
  assert.equal(hostMember.customAppearance.faceStyle, 'sorriso');
  assert.equal(hostMember.customAppearance.enabled, true);

  const guest = await api(`/api/rooms/${code}/join`, {
    name: 'Peixe', characterId: 'peixe_barbatanas',
    customAppearance: { ...custom, bodyColor: 'não-é-cor', accessory: 'inventado' },
  });
  assert.equal(guest.status, 200);
  const guestId = guest.json.memberId;
  const guestMember = guest.json.room.members.find((m: any) => m.id === guestId);
  assert.equal(guestMember.characterId, 'peixe_barbatanas');
  assert.equal(guestMember.customAppearance.bodyColor, '#1d4ed8', 'cor inválida sanitizada');
  assert.equal(guestMember.customAppearance.accessory, 'nenhum');

  const host = connect();
  const guestSocket = connect();
  await Promise.all([waitEvent(host, 'connect'), waitEvent(guestSocket, 'connect')]);
  host.emit('room:join', { code, memberId: hostId, memberToken: created.json.memberToken });
  guestSocket.emit('room:join', { code, memberId: guestId, memberToken: guest.json.memberToken });
  await sleep(200);
  const started = waitEvent(host, 'room:started');
  host.emit('room:start', { code, memberId: hostId });
  const startRoom = await started;
  const hostSpawn = startRoom.members.find((m: any) => m.id === hostId);
  const guestSpawn = startRoom.members.find((m: any) => m.id === guestId);

  // Facada de longe (humano): recusada, sem dano.
  host.emit('player:state', {
    seq: 1, x: hostSpawn.x, y: hostSpawn.y, z: hostSpawn.z,
    yaw: 0, pitch: 0, crouching: false, sprinting: false, lean: 0, weaponId: 'faca', reloading: false,
  });
  await sleep(150);
  host.emit('player:hit', {
    targetId: guestId, damage: 180, headshot: false, weaponLabel: 'FACA',
    origin: { x: hostSpawn.x, y: hostSpawn.y + 1.35, z: hostSpawn.z },
  });
  await expectNoEvent(guestSocket, 'player:damaged', 350);
  let room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.members.find((m: any) => m.id === guestId).hp, 100);

  // Facada nas costas via bot do anfitrião: servidor recalcula e mata.
  // Convidado vermelho nasce com yaw=PI (olha +Z); costas = z-1.
  const killed = waitEvent(host, 'player:killed', 3000, (p: any) => p.victimId === guestId);
  host.emit('player:hit', {
    targetId: guestId, damage: 999, headshot: false, weaponLabel: 'FACA',
    origin: { x: guestSpawn.x, y: guestSpawn.y + 1.35, z: guestSpawn.z - 1 },
    overrideAttackerId: 'blue_bot_0', overrideAttackerName: 'RAFA', overrideAttackerTeam: 'blue',
  });
  const kill = await killed;
  assert.equal(kill.weaponLabel, 'FACA');
  assert.equal(kill.blueScore, 1);
  room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.members.find((m: any) => m.id === guestId).alive, false);
  host.disconnect();
  guestSocket.disconnect();
});

test('regressão: anfitrião desliga e volta — continua anfitrião e inicia; start sem join com token funciona', async () => {
  const created = await api('/api/rooms', { hostName: 'HOST', visibility: 'private' });
  const code: string = created.json.room.code;
  const hostId: string = created.json.memberId;
  const hostToken: string = created.json.memberToken;
  const guest = await api(`/api/rooms/${code}/join`, { name: 'GUEST' });
  const guestId: string = guest.json.memberId;

  const host = connect();
  const guestSocket = connect();
  await Promise.all([waitEvent(host, 'connect'), waitEvent(guestSocket, 'connect')]);
  host.emit('room:join', { code, memberId: hostId, memberToken: hostToken });
  guestSocket.emit('room:join', { code, memberId: guestId, memberToken: guest.json.memberToken });
  await sleep(250);

  // Convidado a tentar iniciar recebe erro visível (antes: silêncio).
  const guestErr = waitEvent(guestSocket, 'room:error');
  guestSocket.emit('room:start', { code, memberId: guestId, memberToken: guest.json.memberToken });
  assert.match((await guestErr).message, /anfitrião/);

  // Anfitrião troca de app: socket cai. Não perde o lugar nem o host.
  host.disconnect();
  await sleep(400);
  let room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.members.length, 2, 'sala não pode desaparecer com desligação temporária');
  assert.equal(room.members.find((m: any) => m.id === hostId).isHost, true, 'host mantém-se após desligação temporária');
  assert.equal(room.members.find((m: any) => m.id === guestId).isHost, false);

  // Volta com socket novo e clica INICIAR antes de qualquer room:join:
  // token válido revincula e a partida arranca para os dois.
  const host2 = connect();
  await waitEvent(host2, 'connect');
  const startedHost = waitEvent(host2, 'room:started');
  const startedGuest = waitEvent(guestSocket, 'room:started');
  host2.emit('room:start', { code, memberId: hostId, memberToken: hostToken });
  assert.equal((await startedHost).status, 'playing');
  assert.equal((await startedGuest).status, 'playing');
  room = (await api(`/api/rooms/${code}`)).json;
  assert.equal(room.status, 'playing');
  host2.disconnect();
  guestSocket.disconnect();
});
