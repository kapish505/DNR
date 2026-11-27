# Do Not Resurrect (DNR)

> An afterlife consent layer for AI. **Kiroween 2026 - Frankenstein Track**

[![CI](https://github.com/you/DNR/workflows/CI/badge.svg)](https://github.com/you/DNR/actions)
[![Coverage](https://img.shields.io/codecov/c/github/you/DNR)](https://codecov.io/gh/you/DNR)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Live Demo:** https://dnr.vercel.app

---

## What it does

DNR lets you control whether AI can recreate you after death. You set rules in a soulbound NFT: scopes (voice, text, likeness), audience (family or anyone) and purpose (private or commercial). After you stop sending heartbeats, designated heirs attest your death and unlock time-limited, revocable "summoning passes" for AI apps. Those apps can only read your memories if they hold a valid pass: memories are encrypted in your browser, and the key is released by Lighthouse Kavach only after it checks `SummoningPass.hasValidPass` on-chain for the reader, on every request. Our server never holds keys or plaintext.

---

## 3-Minute Demo Script

1. **Create Consent** (30s)
   - Email login → auto-faucet 0.01 ETH
   - Mint consent token: scopes `[text, voice]`, audience `FAMILY_ONLY`, 2-of-3 heirs
   - Live ECG + countdown ring shows ALIVE state

2. **Miss Heartbeat** (15s)
   - Wait 60 seconds (or fast-forward in demo)
   - ECG flatlines → attestation panel unlocks

3. **Attest Death** (45s)
   - Switch to heir wallet
   - Submit attestation → 1 of 2 candles lit
   - Second heir attests → 2 of 2 candles lit
   - State transitions to DECEASED → consent card becomes engraved headstone

4. **Mint Pass** (30s)
   - Heir mints summoning pass for AI app (7-day expiry, scopes: `text`)
   - Pass details shown with Etherscan link

5. **Seance** (45s)
   - Navigate to `/seance/{passId}`
   - Lit candle burns (flame height = time to expiry)
   - Chat with AI persona → memories stream like ink
   - Every response ends with: _"— Synthetic recreation, consented under Pass #1"_

6. **Revoke** (15s)
   - Heir clicks "Revoke Pass"
   - Candle snuffs with smoke wisp
   - Persona stops mid-sentence → last message fades to ash
   - Input locks, shows revoke tx link

**Try it now:** `/demo` shows split view (estate left, seance right) so you see revoke → silence happen on one screen.

---

## Architecture

```mermaid
graph TB
    subgraph "Frontend"
        Web[Next.js Web UI]
    end

    subgraph "Blockchain"
        CT[ConsentToken<br/>ERC-721+ERC-5192]
        SP[SummoningPass<br/>ERC-721]
    end

    subgraph "Key Custody"
        Kavach[Lighthouse Kavach<br/>releases key only if<br/>hasValidPass is true]
    end

    subgraph "Storage"
        Store[Supabase Storage<br/>Encrypted Memories]
    end

    subgraph "AI Layer"
        MCP[MCP Server<br/>verify_pass, fetch_memories]
        Gemini[Google Gemini<br/>AI Persona]
    end

    Web -->|mint/heartbeat/attest| CT
    Web -->|mint/revoke pass| SP
    Web -->|seal: ciphertext only| Store
    Web -->|seal / recover key| Kavach
    Web -->|API: /seance| Gemini
    Kavach -->|eth_call hasValidPass| SP
    MCP -->|check consent| CT
    MCP -->|verify pass| SP
    MCP -->|recover key| Kavach
    Gemini -->|fetch via MCP| MCP
```

**Key handling:** Encryption and decryption happen on the client. Kavach holds the key under one rule, `hasValidPass(reader, token, scope)`, sealed with no owner, so nobody (including the person who sealed it) can bypass or change it. The server stores ciphertext only. Trust caveat: Kavach's shards are all held by Lighthouse. Details: [docs/VAULT_DESIGN.md](docs/VAULT_DESIGN.md).

---

## Setup

### Prerequisites

- Node.js 18+
- Foundry
- Git

### Installation

```bash
# Clone with submodules
git clone --recurse-submodules https://github.com/you/DNR.git
cd DNR

# If already cloned, init submodules
git submodule update --init --recursive

# Install Foundry dependencies
cd contracts
forge install

# Install web dependencies
cd ../web
npm install

# Install MCP server dependencies
cd ../mcp-server
npm install
```

### Environment Setup

Copy `.env.example` to `.env` in root, web/, and mcp-server/:

```bash
cp .env.example .env
cp web/.env.example web/.env.local
cp mcp-server/.env.example mcp-server/.env
```

Fill in:
- `PRIVATE_KEY` - Your deployer wallet private key
- `NEXT_PUBLIC_PRIVY_APP_ID` - From https://dashboard.privy.io/
- `SUPABASE_URL` / `SUPABASE_SECRET_KEY` / `SUPABASE_BUCKET` - Ciphertext storage (free)
- `GEMINI_API_KEY` - Persona model (free key from aistudio.google.com)
- See `.env.example` files for full list

### Deploy Contracts

```bash
# Deploy to Ethereum Sepolia
forge script script/Deploy.s.sol \
  --rpc-url $RPC_URL \
  --broadcast \
  --verify

# Addresses written to deployments/base-sepolia.json
# Copy addresses to .env files
```

### Run Locally

```bash
# Web UI
cd web
npm run dev
# → http://localhost:3000

# MCP Server (for AI integration)
cd mcp-server
npm run build
npm start
```

---

## Deployed Addresses

| Contract | Address | Network | Deploy block |
|----------|---------|---------|--------------|
| ConsentToken | [`0xD16844671A58F1c9324E30C2B2d3a9C4000f1E57`](https://sepolia.etherscan.io/address/0xD16844671A58F1c9324E30C2B2d3a9C4000f1E57#code) | Ethereum Sepolia (11155111) | 12184346 |
| SummoningPass | [`0xEcCcECbAa16938e2576B0593fb74abBeeB58082C`](https://sepolia.etherscan.io/address/0xEcCcECbAa16938e2576B0593fb74abBeeB58082C#code) | Ethereum Sepolia (11155111) | 12184774 |

Both contracts are source-verified on Etherscan and Sourcify (Solidity 0.8.24, optimizer 200 runs, EVM `cancun`). The deployment record is in [`deployments/sepolia.json`](deployments/sepolia.json).

To host the app on free tiers (Vercel + Upstash Redis), follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Test Coverage

![Coverage](https://img.shields.io/codecov/c/github/you/DNR)

```bash
# Contracts
forge test          # 55+ tests (unit + fuzz + invariant)
forge coverage      # Target: ≥95% lines
forge snapshot      # Gas benchmarks

# Web
cd web
npm test            # Vitest unit tests
npm run test:e2e    # Playwright E2E

# MCP Server
cd mcp-server
npm test            # Vitest with mocked viem
```

**Invariant Tests (P1-P6):**
- P1: Soulbound While Alive
- P2: No Resurrection (DECEASED is permanent)
- P3: M-of-N Attestation Threshold
- P4: Heartbeat Grace Period
- P5: Deceased Count Valid
- P6: Ghost Variable Consistency

---

## Out of Scope

DNR is a **demo/prototype** for Kiroween 2026. The following are intentionally excluded:

- ❌ Production-grade key management (use hardware wallets in prod)
- ❌ IPFS pinning for ciphertext (Supabase Storage only for demo)
- ❌ Multi-chain support (Ethereum Sepolia only)
- ❌ Real biometric heartbeat sensors (manual heartbeat for demo)
- ❌ Legal enforceability of digital consent (consult a lawyer)
- ❌ Mainnet deployment (testnet only until audited)

---

## Tech Stack

**Locked per `tech.md` steering:**

- **Blockchain:** Solidity ^0.8.24, Foundry, OpenZeppelin v5, Ethereum Sepolia
- **Frontend:** Next.js 14 (App Router), TypeScript strict, Tailwind, wagmi + viem
- **Wallets:** Privy embedded wallets (email login, no popups)
- **Vault:** Lighthouse Kavach key custody + AES-256-GCM (WebCrypto) + Supabase Storage for ciphertext
- **Storage:** Supabase Storage, private bucket (encrypted ciphertext)
- **AI:** Google Gemini (AI persona, streamed over REST); voice is the browser's built-in speech synthesis
- **MCP:** @modelcontextprotocol/sdk with zod schemas
- **Tests:** Foundry (unit/fuzz/invariant), Vitest, Playwright

**No dependency swaps without asking.**

---

## How We Used Kiro

See [docs/HOW_WE_USED_KIRO.md](docs/HOW_WE_USED_KIRO.md) for full breakdown.

**TL;DR:**
- **Specs:** EARS notation requirements with correctness properties (P1-P6) guided invariant tests
- **Steering:** `contracts-security.md` caught CEI violation before commit; `ui-theme.md` enforced state signaling
- **Hooks:** `abi-regenerate.kiro.hook` auto-generated wagmi/MCP ABIs after contract changes
- **MCP:** Used `check_consent` tool during development to verify logic before writing UI

---

## Frankenstein Stitch

> _How the unlikely parts form one body_

- **Smart contracts** (on-chain rules) + **Kavach key custody** (keys released only on an on-chain check) = consent that AI cannot bypass
- **Soulbound NFTs** (non-transferable while alive) + **Time-limited passes** (expiring permissions) = reversible digital afterlife
- **M-of-N heir attestation** (distributed trust) + **Any-heir revoke** (one heir can stop a pass) = family agreement with no single point of failure
- **Two-RPC verification** (one RPC can't fake the answer) + **60-second challenge** (prevents replay) = checks that trust no single RPC and can't be replayed
- **MCP standard** (AI interop) + **ODRL export** (rights language) = any assistant that speaks MCP can check consent

---

## Startup Track

See [docs/STARTUP.md](docs/STARTUP.md) for business model, market analysis, and go-to-market strategy.

**One-liner:** _Consent infrastructure for the $20B digital estate market, with AI apps paying per verification and estates paying for premium features._

---

## License

MIT License - See [LICENSE](LICENSE)

---

## Contributing

Contributions welcome! Please:
1. Read [docs/SECURITY.md](docs/SECURITY.md) for threat model
2. Follow existing code style (Foundry tests, Vitest, Playwright)
3. Add tests for new features
4. Run `forge fmt` and `npm run lint` before committing

---

## Contact

- **Demo:** https://dnr.vercel.app
- **Docs:** [docs/](docs/)
- **Security:** security@dnr.example.com
- **Twitter:** @DNRProtocol (placeholder)

Built for **Kiroween 2026** with [Kiro](https://kiro.dev) 🎃


---

## Frankenstein: Five Parts Stitched Together

DNR is five separate systems stitched into one, the way Frankenstein's monster was assembled from parts.

### 1. The Body: Smart Contracts (Solidity + Foundry)
**Purpose**: On-chain consent logic, immutable state machine

- **ConsentToken**: ERC-721 + ERC-5192 soulbound NFT with heartbeat + attestation  
- **SummoningPass**: Time-limited, revocable access tokens  
- **Why needed**: Decentralized source of truth, no central authority can forge consent

### 2. The Brain: Lighthouse Kavach (Key Custody)
**Purpose**: Release a vault key only to a grantee whose pass is valid right now

- **Rule**: `SummoningPass.hasValidPass(reader, token, keccak256(scope)) == true`, checked on-chain on every request
- **No owner**: sealed in `ACCESS_CONDITIONS` mode, so the rule cannot be bypassed or loosened
- **Why needed**: Our server can't decrypt anything; a revoked pass is refused immediately

### 3. The Heart: Encrypted Vault (Supabase Storage + AES-256-GCM)
**Purpose**: Store encrypted memories (ciphertext only)

- **Encryption**: AES-256-GCM in the owner's browser (WebCrypto)  
- **Key**: held by Kavach as 5 shards, never by our server  
- **Why needed**: Memories stay encrypted until the holder of a valid pass decrypts them

### 4. The Voice: AI Persona (Google Gemini)
**Purpose**: Synthetic recreation of the deceased within consent boundaries

- **System prompt**: Built from decrypted memories (text scope only)  
- **Streaming**: Server-Sent Events for real-time responses  
- **Signature**: Every response ends with consent pass attribution  
- **Why needed**: The actual AI interaction, constrained by vault and pass

### 5. The Nervous System: MCP Integration (Model Context Protocol)
**Purpose**: Allow AI apps to verify consent and fetch memories

- **Tools**: `verify_pass`, `fetch_memories`, `get_consent_rules`  
- **Gated access**: Signs nonce challenges, calls vault API  
- **Why needed**: Standardized interface for AI apps to respect DNR protocol

---

**Why "Frankenstein"?**

No part works alone. The smart contract can't store memories. The vault can't verify consent. The AI can't prove permission. The key custodian can't decide who is allowed without the chain. 

Joined at each boundary, they give you **control over your digital afterlife**.

---

## How We Used Kiro

Four examples from the build:

### 1. Spec → Task → Test → Commit Chain

**Requirement**: "Pass must include `isValid()` check on both RPCs before decryption"

- **Spec mode**: Created requirement in tasks.md  
- **Task generated**: "Add IS_VALID_SELECTOR and dual-RPC calls to decrypt.js"  
- **Test added**: Property test proving `isValid=false` never returns plaintext  
- **Commit**: Fixed P8 enforcement with isValid as single authority  
- **Files**: `lit-actions/decrypt.js` (since replaced by the Kavach vault, see [docs/VAULT_DESIGN.md](docs/VAULT_DESIGN.md)), `web/src/app/api/vault/__tests__/vault-property.test.ts`

The security invariant had a test before the code that enforces it.

### 2. Hook Catching Failing Test

**Hook**: `.kiro/hooks/solidity-guard.json` (PostFileSave on `contracts/**/*.sol`)

- **Trigger**: Edited ConsentToken.sol, accidentally removed reentrancy guard  
- **Hook ran**: `forge test`  
- **Result**: ❌ Test failed, preventing bad commit  
- **Fix**: Re-added guard, test passed, commit allowed

The security regression never reached code review.

### 3. MCP Tool Verifying Pass

**Tool**: `verify_pass` from MCP server

- **Context**: Building seance UI, needed to test pass validity  
- **Action**: Called `verify_pass(passId=0)` via Kiro  
- **Result**: Returned `{ valid: false, reason: "Pass expired" }`  
- **Outcome**: Fixed the UI's expiry calculation before the bug reached production

Testing contract reads through MCP, without a deploy, caught edge cases early.

### 4. Steering Preventing Dependency Swap

**Steering**: `.kiro/steering/tech.md` (locked stack)

- **Context**: Considered using `styled-components` for theme  
- **Kiro response**: "Never add or swap a dependency without asking. Tech stack is locked."  
- **Outcome**: Stuck with Tailwind, kept codebase consistent

The steering file kept the stack locked even when another library looked tempting.

---

