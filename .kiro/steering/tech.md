---
inclusion: always
---

# LOCKED STACK

**Never add or swap a dependency without asking.**

## Blockchain

- **Chain**: Ethereum Sepolia testnet only (chain ID 11155111). Changed from Base Sepolia on 2026-11-22 because Base Sepolia test ETH could not be obtained. All chain settings live in `web/src/lib/chain.ts` (web) and `RPC_URL` (MCP server, Foundry).
- **Contracts**: Solidity ^0.8.24, Foundry, OpenZeppelin Contracts v5.

## Frontend

- **Web**: Next.js (App Router), TypeScript strict, Tailwind, wagmi + viem.
- **Wallets**: Privy embedded wallets with email login. No wallet popups.
- **Backend**: Drips testnet ETH to each new wallet from a funded faucet key.

## Data Vault

- **Vault**: Lighthouse Kavach (`@lighthouse-web3/kavach`) for key custody, AES-256-GCM (WebCrypto) for data, Supabase Storage (private bucket) for ciphertext.
  - Storage moved from AWS S3 to Supabase Storage on 2026-11-27: AWS account activation required payment.
  - Changed from Lit Protocol on 2026-11-22: Lit requires paid credits; TACo was evaluated and rejected because its network is offline (its hosts no longer resolve). Kavach was verified live against the Sepolia contracts before adoption.
  - **Design**: Memories are encrypted in the owner's browser. The key is split into 5 shards held by Kavach under one rule: `SummoningPass.hasValidPass(:userAddress, consentTokenId, keccak256(scope)) == true`, sealed in `ACCESS_CONDITIONS` mode so the vault has no owner who could bypass or change the rule. Grantees recover the key and decrypt client-side; the server stores ciphertext only and never sees keys or plaintext.
  - **Trust**: all Kavach shard endpoints are served by Lighthouse (`encryption.lighthouse.storage`), so Lighthouse is the trusted key custodian. Do not describe this as decentralized threshold encryption.
  - The server verifies every seal: it reads the stored rule back from Kavach and rejects anything that is not exactly the rule above with a zero owner.

## AI Integration

- **Chat persona**: Google Gemini over its REST streaming API (`web/src/lib/persona.ts`), model from `GEMINI_MODEL` (default `gemini-flash-lite-latest`, fallback `gemini-flash-latest`: aliases survive model retirements; `gemini-2.5-flash` was closed to new keys, and the full Flash model allows only 20 free requests a day and spends output tokens on hidden reasoning). Moved from AWS Bedrock on 2026-11-27 (AWS required payment).
- **Voice**: the browser's built-in `speechSynthesis` stock voice, no custom training and no server route.
- **MCP server**: TypeScript, official @modelcontextprotocol/sdk.
- **Storage**: Vault ciphertext and manifests in Supabase Storage (`web/src/lib/vaultStore.ts`).

## Testing

- **Tests**: Foundry unit + fuzz + invariant tests, Vitest for TS, Playwright for API, UI and the core-flow e2e on Sepolia.
- **Gas**: measure on Sepolia, not with `forge test --gas-report`. Sepolia charges far more for storage writes (final `approvePass` ~1.4M on Sepolia vs ~490k locally). Threshold-crossing calls (`attestDeath`, `approvePass`) use fixed gas limits, because a lagging node's estimate prices the cheap path. Measured 2026-11-28: a threshold-1 `proposePass` that mints ~2.13M, a first `DnrRegistry.setVaultIndex` ~378k (limits: approve 3M, index 800k, record 600k).
- **Public RPCs** load-balance across nodes that can trail by a block: read related values in one multicall, and poll reads that follow a write.
- **Revocation must win**: the séance asks two independent providers (`rpcUrl`, `secondaryRpcUrl`). Either one seeing the pass revoked or expired ends it at once; the pass is valid only if both say valid. A single lagging node once let the persona answer after a revoke (core-flow e2e, 2026-11-27). The honest guarantee is **silence within about one block (~12 s) plus the 2 s re-check**: no server can see a revoke before its RPC providers have the block. The séance page cuts the conversation as soon as its own browser sees the `PassRevoked` event.

## Phase 2 stack (add-ons behind feature flags)

Read the CURRENT official docs before using any of these; record the version and API in the spec's design.md.

- **Zero knowledge (spec 11)**: Noir 1.0.0 (nargo), `poseidon` lib v0.4.0, `@noir-lang/noir_js` 1.0.0 and `@aztec/bb.js` 5.3.0 (UltraHonk, `verifierTarget: 'evm'`). The Solidity verifier must come from the same bb.js version that proves in the browser (`bun run --cwd web zk:build`); the bb 6 CLI is not on npm and its verifier would not match. `proposePassWithProof` uses a fixed 8M gas limit (~5.81M measured on Sepolia).
- **Gas (spec 6)**: Privy native gas sponsorship (EIP-7702) on Ethereum Sepolia: `useSendTransaction(..., { sponsor: true })`, `@privy-io/react-auth` 3.x (≥ 3.13 for TEE). Chosen over ERC-4337 + Coinbase CDP Paymaster because CDP supports only Base/Base Sepolia and a 4337 account cannot make the `ecrecover` signatures Kavach and the vault gate need. Pimlico was ruled out (card required). Faucet stays for flag-off.
- **Death attestations (spec 8)**: Ethereum Attestation Service on Ethereum Sepolia: EAS `0xC2679fBD37d54388Ce493F1DB75320D236e1815e`, SchemaRegistry `0x0a7E2Ff54e76B8E6659aedc9103FB21c038050D0` (confirmed on chain 2026-11-27). Schema `address consentToken,uint256 tokenId`, revocable, no resolver.
- **Token-bound accounts (spec 9)**: ERC-6551 canonical registry + reference account implementation.
- **ZK (spec 11)**: Noir (nargo) + Barretenberg (bb); verifier from `bb write_solidity_verifier`, own contract; `evm_version = "cancun"`.
- **Storage (spec 12)**: ciphertext pinned to IPFS via Pinata; Supabase Storage is the cache.
- **Voice (spec 10)**: ElevenLabs Instant Voice Clone, only the account owner's own voice, recorded in-app with a spoken consent sentence; clone exists only while a valid pass does. Browser speech is the fallback (Polly was removed with AWS).
- **Provenance (spec 13)**: C2PA SDK for Node (confirm package name and version from contentauthenticity.org).
- **Post-quantum (spec 15)**: `@noble/post-quantum` ML-DSA, off-chain only; checked by the browser, the MCP server and the verify page (Kavach replaced Lit Actions).
- **Rights format (spec 14)**: RSL 1.0 / RSL-MEDIA, only fields in the published spec; DNR-only fields are extensions.

## Configuration

- **Secrets**: .env only, with .env.example committed.

---

# Vault Decision

**Current**: Lighthouse Kavach key custody + client-side AES-256-GCM + Supabase Storage for ciphertext (see Data Vault above).

**Superseded**: Lit Protocol Chipotle (paid credits) and AWS S3/KMS (AWS required payment).

The VaultGate API remains the same regardless of backend:
- `POST /api/vault/nonce` – issue challenge
- `POST /api/vault/dataKey` – decrypt with valid pass
- `POST /api/vault/encrypt` – owner upload (ALIVE only)

---

# Dependency Drift

The following packages are **not** in the LOCKED STACK. Approve or remove each one:

## web

- **ai** (^3.3.0) – Vercel AI SDK. Not imported anywhere (the persona streams Gemini over plain fetch); safe to remove.
- **ipfs-unixfs-importer** (^15.2.0) – IPFS importer. Why is this here?
- **@privy-io/wagmi** (^0.2.0) – Privy wagmi connector. Needed for Privy + wagmi integration.
- **date-fns** (^3.6.0) – Date utility. Used where?
- **clsx** (^2.1.0) – className utility. Used where?
- **tailwind-merge** (^2.5.0) – Tailwind class merger. Used where?

## mcp-server

No drift detected. All dependencies match the stack.

## vaultgate

No vaultgate directory exists yet. If/when created as Express server, **do not** add Express without approval.
