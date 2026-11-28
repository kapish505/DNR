# Spec 16: Installable web app — Design (done)

- `web/src/app/manifest.webmanifest/route.ts`: the manifest (standalone, theme #0B0B0D, 192, 512 and maskable 512 icons). 404 when the flag is off; `metadata.manifest` is only set when it is on.
- Icons in `web/public/icons/`, rendered from `src/app/icon.svg` with Playwright's Chromium. The maskable icon keeps the mark inside the 80% safe zone.
- `web/src/app/sw.js/route.ts`: the worker, served by a route so each deploy gets its own cache name (Vercel commit SHA). It caches only `/offline` and content-hashed `/_next/static/` and `/icons/` files. Navigations are network-first, with `/offline` only when there is no network. API routes and other origins are never handled (AC3). `skipWaiting` and `clients.claim`, and old `dnr-*` caches are deleted on activate (AC5).
- `web/src/components/site/ServiceWorker.tsx`: registers while the flag is on; unregisters every worker while it is off (AC2).
- `web/src/app/offline/page.tsx`: says plainly that nothing can be granted or revoked offline (AC4).
- e2e `web/tests/flags-ui.spec.ts`: flag on → manifest, icons and worker served, worker registered, API excluded from caching (P1 by source check). Flag off → 404s and no registration (P2).
