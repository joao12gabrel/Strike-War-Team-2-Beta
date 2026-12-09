/* Strike War Team 2 Beta — service worker (PWA instalável / offline contra bots)
 *
 * Estratégia pensada para NÃO prender ninguém em cache velha:
 *  - Navegação (index.html): network-first com timeout curto. Com rede,
 *    entra sempre a versão nova; sem rede (ou rede muito lenta), abre a
 *    última versão guardada — é isto que permite jogar contra bots offline.
 *  - Assets com hash do Vite (assets/index-XXXX.js, imagens, texturas):
 *    cache-first. O nome muda a cada build, por isso nunca servem conteúdo
 *    velho com nome novo; builds novos descarregam os ficheiros novos.
 *  - Manifest/ícones/screenshots e fontes Google: stale-while-revalidate.
 *  - socket.io / API / admin / pedidos não-GET: nunca intercetados
 *    (online e painel de estatísticas intactos).
 *
 * No install, descobre os assets do build atual a partir do index.html e do
 * bundle JS e guarda-os todos: assim basta UMA visita com rede para o jogo
 * ficar jogável offline (os assets da primeira visita foram pedidos antes
 * de o SW controlar a página).
 *
 * Subir a versão do CACHE só se esta estratégia mudar; o conteúdo do jogo
 * versiona-se sozinho pelos hashes.
 */
const CACHE = 'strike-war-team-2-beta-v2';
const MAX_ENTRIES = 120;
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('./index.html', SCOPE).href;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
].map((p) => new URL(p, SCOPE).href);
const PROTECTED = new Set(SHELL);

async function putIfOk(cache, url, response) {
  if (response && (response.ok || response.type === 'opaque')) {
    try {
      await cache.put(url, response.clone());
    } catch {
      /* quota cheia ou resposta não guardável: o jogo continua na mesma */
    }
  }
  return response;
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  // Apaga os mais antigos primeiro (ordem de inserção), nunca o shell.
  let excess = keys.length - MAX_ENTRIES;
  for (const req of keys) {
    if (excess <= 0) break;
    if (PROTECTED.has(req.url)) continue;
    if (await cache.delete(req)) excess -= 1;
  }
}

/** Descobre e guarda os assets (JS/CSS/imagens/texturas) do build atual. */
async function precacheBuildAssets(cache) {
  const found = new Set();
  let indexHtml = '';
  try {
    const res = await fetch(INDEX_URL, { cache: 'no-cache', credentials: 'same-origin' });
    if (res.ok) {
      indexHtml = await res.clone().text();
      await putIfOk(cache, INDEX_URL, res);
    }
  } catch {
    /* sem rede no install: fica só o shell; o resto entra em runtime */
  }
  for (const m of indexHtml.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)) {
    found.add(new URL(m[1], SCOPE).href);
  }
  // As imagens/texturas são referenciadas dentro do bundle JS.
  for (const url of [...found].filter((u) => u.endsWith('.js'))) {
    try {
      const res = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
      if (!res.ok) continue;
      const text = await res.clone().text();
      await putIfOk(cache, url, res);
      for (const m of text.matchAll(/assets\/[A-Za-z0-9._-]+\.(?:webp|png|jpe?g|svg|css|woff2?)/g)) {
        found.add(new URL('./' + m[0], SCOPE).href);
      }
      // O Vite também emite `new URL("nome-HASH.webp", import.meta.url)`:
      // nome solto, relativo à pasta do próprio bundle (assets/).
      for (const m of text.matchAll(/["'`]([A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:webp|png|jpe?g|svg|woff2?))["'`]/g)) {
        found.add(new URL(m[1], url).href);
      }
    } catch {
      /* idem */
    }
  }
  await Promise.allSettled(
    [...found].slice(0, MAX_ENTRIES).map(async (url) => {
      if (await cache.match(url)) return;
      const res = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
      await putIfOk(cache, url, res);
    }),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(
        SHELL.map(async (url) => {
          const res = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
          await putIfOk(cache, url, res);
        }),
      );
      await precacheBuildAssets(cache);
      await trimCache(cache);
      // Ativa já: a navegação é network-first, por isso não há risco de
      // prender o jogador numa versão velha por causa disto.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('strike-war-team-') && n !== CACHE)
          .map((n) => caches.delete(n)),
      );
      await trimCache(await caches.open(CACHE));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

const HASHED_ASSET = /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|webp|png|jpe?g|svg|woff2?)$/;
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

async function networkFirstNavigation(event) {
  const cache = await caches.open(CACHE);
  const fresh = (async () => {
    const res = await fetch(INDEX_URL, { cache: 'no-cache', credentials: 'same-origin' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    await putIfOk(cache, INDEX_URL, res.clone());
    return res;
  })();
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 4000));
  try {
    const winner = await Promise.race([fresh, timeout]);
    if (winner) return winner;
    // Rede lenta: abre já a versão guardada e deixa o fetch acabar em
    // segundo plano para atualizar a cache para o próximo arranque.
    event.waitUntil(fresh.catch(() => {}));
  } catch {
    /* offline ou erro de rede: cai para a cache abaixo */
  }
  const cached = (await cache.match(INDEX_URL)) || (await cache.match(event.request));
  if (cached) return cached;
  return new Response(
    '<!doctype html><html lang="pt-PT"><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Strike War Team 2 Beta</title>' +
      '<body style="margin:0;background:#0b0d12;color:#f1f5f9;font-family:system-ui,sans-serif;' +
      'display:grid;place-items:center;min-height:100dvh;text-align:center;padding:24px">' +
      '<div><h1 style="font-size:22px">Strike War Team 2 Beta</h1>' +
      '<p>Sem ligação e o jogo ainda não está guardado neste aparelho.<br>' +
      'Liga-te à internet uma vez para ele ficar disponível offline.</p></div>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );
}

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const res = await fetch(event.request);
  event.waitUntil(putIfOk(cache, event.request, res.clone()).then(() => trimCache(cache)));
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  const network = fetch(event.request)
    .then((res) => putIfOk(cache, event.request, res.clone()).then(() => res))
    .catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  return new Response('', { status: 504, statusText: 'Offline' });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  // Online (salas com amigos), API e painel admin: nunca passar pela cache
  // nem cair no fallback de navegação do jogo (ex.: /admin/stats).
  if (
    url.pathname.includes('/socket.io/') ||
    url.pathname.includes('/api/') ||
    url.pathname.includes('/admin/')
  ) return;
  if (request.mode === 'navigate') {
    if (url.origin === self.location.origin) event.respondWith(networkFirstNavigation(event));
    return;
  }
  if (url.origin === self.location.origin) {
    // Dev (Vite HMR) nunca é intercetado, mesmo se um SW antigo existir.
    if (url.pathname.includes('/@vite/') || url.pathname.includes('/src/')) return;
    event.respondWith(HASHED_ASSET.test(url.pathname) ? cacheFirst(event) : staleWhileRevalidate(event));
    return;
  }
  if (FONT_HOSTS.has(url.hostname)) event.respondWith(staleWhileRevalidate(event));
});
