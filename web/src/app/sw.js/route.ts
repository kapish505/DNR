import { isOn } from '@config/features'

export const dynamic = 'force-dynamic'

// One cache per deploy: a new deploy's worker deletes the old caches (AC5)
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || `local-${Date.now()}`

/**
 * Spec 16: the service worker. It caches only the offline page and content-hashed static assets.
 * It NEVER answers API routes, RPC calls or other origins from cache (AC3): consent state must be
 * live, because a cached "valid" could outlive a revoke.
 */
const worker = `
const CACHE = 'dnr-${VERSION}';
const OFFLINE = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dnr-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Live only: other origins (RPC, Privy, Kavach, Gemini) and every API route
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: always the network; the offline page only when there is no network at all
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  // Content-hashed build assets never change, so cache-first is safe
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      }))
    );
  }
});
`

export function GET() {
  if (!isOn('pwa')) return new Response('Not found', { status: 404 })
  return new Response(worker, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/',
    },
  })
}
