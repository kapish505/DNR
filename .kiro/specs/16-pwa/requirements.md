# Spec 16: Installable web app

## Introduction

As an heir who may need to revoke a pass quickly, I want DNR on my home screen like an app, so that it is one tap away. No native mobile app.

Behind the `pwa` flag. No new dependencies: Next 14's `app/manifest.ts` route and a small hand-written service worker in `public/sw.js`.

## Requirements

**AC1** (manifest): WHILE `pwa` is on, THE SYSTEM SHALL serve a web app manifest with name, short name, start URL `/`, display `standalone`, the graveyard theme colours, and 192 and 512 px icons (one maskable).

**AC2** (service worker): WHILE `pwa` is on, THE SYSTEM SHALL register `/sw.js`. WHILE it is off, THE SYSTEM SHALL unregister any existing worker, so turning the flag off fully reverts.

**AC3** (never cache truth): THE service worker SHALL NOT cache API routes (`/api/*`), RPC calls, or any response that carries pass validity, vault data or séance text. Consent state must always be live: a cached "valid" could outlive a revoke.

**AC4** (offline shell): WHEN offline, navigation SHALL show a themed offline page that says the chain cannot be checked and nothing can be revoked or granted until the connection returns.

**AC5** (updates): A new deploy SHALL take over on the next load (versioned cache name, `skipWaiting` plus `clients.claim`), so heirs never run a stale app.

## Correctness properties

**P1**: For any request whose path starts with `/api/` or whose origin is not the app's, the service worker never answers from cache.
**P2**: With the flag off, after one load no service worker is registered.
