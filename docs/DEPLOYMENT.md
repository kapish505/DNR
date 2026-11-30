# Deployment (free tiers)

| Piece | Where | Why |
|---|---|---|
| Web app + vault gate API | **Vercel** (Hobby) | Next.js native, HTTPS, preview URLs |
| Single-use nonces, faucet rate limit | **Upstash Redis** (free) | Serverless instances share no memory; Upstash speaks HTTPS |
| Contracts | **Ethereum Sepolia** | Already deployed and verified (see README) |
| Vault keys | **Lighthouse Kavach** (free) | Releases keys only when `hasValidPass` holds on-chain; no account or API key |
| MCP server | **Runs locally** (stdio) | Kiro and other MCP clients launch it as a process; it has no web port |
| Sealed-memory ciphertext | **Supabase Storage** (free) | Private bucket; the server stores ciphertext only |
| Persona model | **Google Gemini** (free API key) | Streams the persona's replies; no card needed |
| Voice | **The visitor's browser** | Built-in speech synthesis, nothing to configure |

Render also works for the web app (one long-running instance, so even in-memory state would hold), but the free tier sleeps after inactivity and takes a minute to wake. Vercel is the better choice for judges.

## Costs

Everything above is on a free tier with no card. Gemini's free tier is rate limited. The app defaults to Flash-Lite (`gemini-flash-lite-latest`) because the full Flash model allowed only 20 requests a day on the free tier (checked 2026-11-27); if the default model is overloaded or out of quota, the app retries and falls back to `GEMINI_FALLBACK_MODEL`.

## 0. Supabase Storage and Gemini

**Supabase**
1. Create a free project at supabase.com.
2. Storage → New bucket → name `vault`, leave **Public** off.
3. Project Settings → API Keys → copy the **secret key** (`sb_secret_…`; the legacy `service_role` key also works) and the **Project URL**.
4. These go in `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET=vault`. Server only: never prefix them with `NEXT_PUBLIC_`.

**Gemini**
1. Open aistudio.google.com → Get API key → Create API key.
2. Put it in `GEMINI_API_KEY`.

## 1. Upstash Redis

1. Create a free Redis database at upstash.com, in the region closest to your Vercel region.
2. Copy the **REST URL** and **REST token**.
   (Or add Upstash from the Vercel Marketplace. It sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the app also reads.)

Without these, the vault routes return 503 on Vercel instead of failing at random.

## 2. Vercel project

1. Import the GitHub repo.
2. **Root Directory:** `web`. Keep "Include files outside the Root Directory" on (the Bun workspace lockfile is at the repo root).
3. Framework: Next.js. Build command: `bun run build` (just `next build`; generated ABIs are committed, so no Foundry is needed). Install command: `bun install`.
4. Environment variables (Production and Preview):

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_RPC_URL` | A free **Alchemy or Infura** Sepolia URL. The public `https://ethereum-sepolia-rpc.publicnode.com` works but rate-limits (HTTP 429) under load |
| `NEXT_PUBLIC_RPC_URL_SECONDARY` | `https://sepolia.gateway.tenderly.co` (must be a different provider) |
| `NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS` | `0x1e69794e742D031a1536c7d037bd303aA28DD510` |
| `NEXT_PUBLIC_SUMMONING_PASS_ADDRESS` | `0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae` |
| `NEXT_PUBLIC_DEPLOY_BLOCK` | `12222026` |
| `NEXT_PUBLIC_PRIVY_APP_ID` | from the Privy dashboard |
| `PRIVY_APP_SECRET` | from the Privy dashboard |
| `NEXT_PUBLIC_VAULTGATE_URL` | your Vercel URL, e.g. `https://dnr-ten.vercel.app` |
| `NEXT_PUBLIC_BASE_URL` | same Vercel URL |
| `SEANCE_SESSION_SECRET` | `openssl rand -hex 32`. **Required**: every instance must share it |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | from step 1 |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_BUCKET` | from step 0 (`vault`) |
| `GEMINI_API_KEY` | from step 0 |
| `GEMINI_MODEL` | optional, defaults to `gemini-flash-lite-latest` |
| `NEXT_PUBLIC_FEATURES` | Phase 2 add-ons: `none` (default), `all`, or a list such as `deathProof,estateWallet,rslInterop,pwa`. `gasless` also needs Privy's TEE wallets and fee sponsorship turned on in the Privy dashboard |
| `NEXT_PUBLIC_ERC6551_REGISTRY` | `0x000000006551c19487814612e58FE06813775758` (estate wallet) |
| `NEXT_PUBLIC_ESTATE_IMPLEMENTATION` | `0x68Cf6166bA0dF606ED99f7d74B77dDd264743A8d` (estate wallet) |
| `NEXT_PUBLIC_EAS_ADDRESS` | `0xC2679fBD37d54388Ce493F1DB75320D236e1815e` (death proof) |
| `NEXT_PUBLIC_DEATH_SCHEMA` | `0x348ad19b2a29d413940566fbba6698b8b7235aec471b4ca8723fa54f9bef96ae` (death proof) |
| `NEXT_PUBLIC_PQ_SCHEMA` | `0x962f2621dc905df66030d4fc46ba3bb82050dc6cdf010f594409a5db437ac8be` (post-quantum consent anchor) |
| `NEXT_PUBLIC_DNR_REGISTRY` | `0xAFfF96E7BB6cE2181c8a13BEAE9D0f1D54c69a50` (specs 12 and 13) |
| `NEXT_PUBLIC_PROVENANCE_RECORDER` | `0x38EbD1429D49882c99B73082F27B8881B5Fed9b6` (the recorder the registry accepts) |
| `PINATA_JWT` | secret, spec 12 (`ipfsStorage`) |
| `PINATA_GATEWAY` | optional, your Pinata dedicated gateway domain |
| `PROVENANCE_RECORDER_KEY` | secret, spec 13: the funded key of the recorder address above |
| `C2PA_SIGNER_CERT_CHAIN` | secret-ish, spec 13: base64 PEM chain (leaf, then the root in `web/public/provenance/dnr-root.pem`) |
| `C2PA_SIGNER_KEY` | secret, spec 13: base64 PKCS#8 signing key |
| `VOICE_CLONE_SPACE` | optional, spec 10: Hugging Face Space running Chatterbox (default `ResembleAI/Chatterbox`) |
| `HF_TOKEN` | optional, spec 10: raises the Space's free GPU quota |
| `FAUCET_PRIVATE_KEY` | a separate, funded Sepolia wallet (never the deployer) |
| `FAUCET_DRIP_AMOUNT` | `0.01` |
| `FAUCET_RATE_LIMIT_HOURS` | `1` |

5. Deploy.

Long-running routes (seance streaming, vault seal and read) set `maxDuration = 60`, the Hobby maximum.

## 3. Privy

Add the Vercel domain (and preview domains if you use them) to the app's allowed origins in the Privy dashboard.

## 4. Check the deployment

```bash
cd web && E2E_BASE_URL=https://your-app.vercel.app bunx playwright test
```

The API tests exercise the gate against the live contracts: no valid pass means no key, nonces are single use, uploads are bound to the exact file. UI tests run once Privy is configured.

## 5. MCP server (local, for Kiro)

```bash
cd mcp-server && bun run build
```

`.kiro/settings/mcp.json` launches `mcp-server/dist/index.js` with the Sepolia RPC and contract addresses. `fetch_memories` additionally needs `VAULTGATE_URL` (your Vercel URL) and a `GRANTEE_PRIVATE_KEY` in `mcp-server/.env`.
