# Deployment (free tiers)

| Piece | Where | Why |
|---|---|---|
| Web app + vault gate API | **Vercel** (Hobby) | Next.js native, HTTPS, preview URLs |
| Single-use nonces, faucet rate limit | **Upstash Redis** (free) | Serverless instances share no memory; Upstash speaks HTTPS |
| Contracts | **Ethereum Sepolia** | Already deployed and verified (see README) |
| Vault keys | **Lighthouse Kavach** (free) | Releases keys only when `hasValidPass` holds on-chain; no account or API key |
| MCP server | **Runs locally** (stdio) | Kiro and other MCP clients launch it as a process; it has no web port |
| Supabase | Not needed | Upstash covers the only shared state |

Render also works for the web app (one long-running instance, so even in-memory state would hold), but the free tier sleeps after inactivity and takes a minute to wake. Vercel is the better choice for judges.

## Costs that are not free

- **Amazon Bedrock** bills per token. A demo costs cents (new AWS accounts get signup credits).
- Polly and S3 have free tiers that easily cover a demo.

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
| `NEXT_PUBLIC_RPC_URL_SECONDARY` | `https://sepolia.drpc.org` (must be a different provider) |
| `NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS` | `0xD16844671A58F1c9324E30C2B2d3a9C4000f1E57` |
| `NEXT_PUBLIC_SUMMONING_PASS_ADDRESS` | `0xEcCcECbAa16938e2576B0593fb74abBeeB58082C` |
| `NEXT_PUBLIC_DEPLOY_BLOCK` | `12184346` |
| `NEXT_PUBLIC_PRIVY_APP_ID` | from the Privy dashboard |
| `PRIVY_APP_SECRET` | from the Privy dashboard |
| `NEXT_PUBLIC_VAULTGATE_URL` | your Vercel URL, e.g. `https://dnr.vercel.app` |
| `NEXT_PUBLIC_BASE_URL` | same Vercel URL |
| `SEANCE_SESSION_SECRET` | `openssl rand -hex 32`. **Required**: every instance must share it |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | from step 1 |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | IAM user with Bedrock invoke, Polly synthesize, and S3 get/put on the bucket only |
| `AWS_REGION`, `AWS_BEDROCK_REGION`, `AWS_S3_REGION` | e.g. `us-east-1` |
| `AWS_S3_BUCKET` | private bucket (block all public access) |
| `BEDROCK_MODEL_ID` | a model enabled for your account in that region |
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
