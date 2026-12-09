import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countryFromHeaders, normalizeDevice, StatsTracker, statsTokenMatches } from './stats';

const noRooms = { total: 0, waiting: 0, playing: 0, public: 0, private: 0, playersConnected: 0 };

test('stats: novos vs repetidos, dispositivos e países', () => {
  const stats = new StatsTracker();
  assert.equal(stats.recordVisit({ visitorId: 'visitor-aaa', device: 'telemovel', country: 'PT' }).returning, false);
  assert.equal(stats.recordVisit({ visitorId: 'visitor-aaa', device: 'telemovel', country: 'PT' }).returning, true);
  assert.equal(stats.recordVisit({ visitorId: 'visitor-bbb', device: 'computador', country: 'BR' }).returning, false);
  const snap = stats.snapshot(noRooms);
  assert.equal(snap.visits.total, 3);
  assert.equal(snap.visits.uniqueVisitors, 2);
  assert.equal(snap.visits.newVisitors, 2);
  assert.equal(snap.visits.returningVisits, 1);
  assert.deepEqual(snap.devices[0], { name: 'telemovel', count: 2 });
  assert.deepEqual(snap.countries[0], { name: 'PT', count: 2 });
  // Sem IP em lado nenhum do snapshot.
  assert.equal(JSON.stringify(snap).includes('visitor-aaa'), false);
});

test('stats: país só de headers, dispositivo por UA', () => {
  assert.equal(countryFromHeaders({ 'cf-ipcountry': 'pt' }), 'PT');
  assert.equal(countryFromHeaders({}), 'desconhecido');
  assert.equal(countryFromHeaders({ 'cf-ipcountry': 'XX' }), 'desconhecido');
  assert.equal(normalizeDevice(undefined, 'Mozilla/5.0 (iPhone; CPU iPhone OS) Mobile'), 'telemovel');
  assert.equal(normalizeDevice(undefined, 'Mozilla/5.0 (Windows NT 10.0)'), 'computador');
});

test('stats: online, salas e token', () => {
  const stats = new StatsTracker();
  stats.socketConnected();
  stats.socketConnected();
  stats.socketDisconnected();
  stats.roomCreated();
  stats.matchStarted();
  const snap = stats.snapshot({ total: 1, waiting: 0, playing: 1, public: 1, private: 0, playersConnected: 2 });
  assert.equal(snap.online.socketsNow, 1);
  assert.equal(snap.online.socketsPeak, 2);
  assert.equal(snap.rooms.createdTotal, 1);
  assert.equal(snap.rooms.matchesStartedTotal, 1);
  assert.equal(statsTokenMatches('segredo-longo-123', 'segredo-longo-123'), true);
  assert.equal(statsTokenMatches('errado', 'segredo-longo-123'), false);
  assert.equal(statsTokenMatches('segredo-longo-123', undefined), false);
  assert.equal(statsTokenMatches('curto', 'curto'), false);
});
