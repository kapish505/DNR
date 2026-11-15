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

- **Vault**: Lighthouse Kavach (`@lighthouse-web3/kavach`) for key custody, AES-256-GCM (WebCrypto) for data, AWS S3 for ciphertext.
  - Changed from Lit Protocol on 2026-11-22: Lit requires paid credits; TACo was evaluated and rejected because its network is offline (its hosts no longer resolve). Kavach was verified live against the Sepolia contracts before adoption.
  - **Design**: Memories are encrypted in the owner's browser. The key is split into 5 shards held by Kavach under one rule: `SummoningPass.hasValidPass(:userAddress, consentTokenId, keccak256(scope)) == true`, sealed in `ACCESS_CONDITIONS` mode so the vault has no owner who could bypass or change the rule. Grantees recover the key and decrypt client-side; the server stores ciphertext only and never sees keys or plaintext.
  - **Trust**: all Kavach shard endpoints are served by Lighthouse (`encryption.lighthouse.storage`), so Lighthouse is the trusted key custodian. Do not describe this as decentralized threshold encryption.
  - The server verifies every seal: it reads the stored rule back from Kavach and rejects anything that is not exactly the rule above with a zero owner.

## AI Integration

- **Chat persona**: AWS Bedrock, model ID from env. Voice cloning: Polly stock voice, no custom training.
- **MCP server**: TypeScript, official @modelcontextprotocol/sdk.
- **S3**: Vault ciphertext and MCP memory corpus stored in S3.

## Testing

- **Tests**: Foundry unit + fuzz + invariant tests, Vitest for TS.

## Configuration

- **Secrets**: .env only, with .env.example committed.

---

# Vault Decision

**Primary**: Lit Protocol Chipotle (PKP + Lit Actions + S3).

**Fallback**: AES-256-GCM + AWS KMS behind the same VaultGate interface. Only build if instructed.

The VaultGate API remains the same regardless of backend:
- `POST /api/vault/nonce` – issue challenge
- `POST /api/vault/dataKey` – decrypt with valid pass
- `POST /api/vault/encrypt` – owner upload (ALIVE only)

---

# Dependency Drift

The following packages are **not** in the LOCKED STACK. Approve or remove each one:

## web

- **ai** (^3.3.0) – Vercel AI SDK. Used for streaming Bedrock responses?
- **ipfs-unixfs-importer** (^15.2.0) – IPFS importer. Why is this here?
- **@privy-io/wagmi** (^0.2.0) – Privy wagmi connector. Needed for Privy + wagmi integration.
- **date-fns** (^3.6.0) – Date utility. Used where?
- **clsx** (^2.1.0) – className utility. Used where?
- **tailwind-merge** (^2.5.0) – Tailwind class merger. Used where?

## mcp-server

No drift detected. All dependencies match the stack.

## vaultgate

No vaultgate directory exists yet. If/when created as Express server, **do not** add Express without approval.
