# Do Not Resurrect

**Decide, while you're alive, whether AI may imitate you after you die.**

[![CI](https://github.com/kapish505/DNR/actions/workflows/ci.yml/badge.svg)](https://github.com/kapish505/DNR/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Contracts: Sepolia](https://img.shields.io/badge/contracts-Ethereum%20Sepolia-6b7280)](#deployed-contracts)

Kiroween 2026 · Frankenstein category

<!-- Live demo: add the Vercel URL here once it's deployed -->

---

## In 30 seconds

**What it is.** Chatbots built from dead people's messages already exist, and nobody asked the dead. With DNR you write the rules once, while you're alive: what an AI may use (your writing, your voice), who may talk to it, and for what. After you're gone, your family holds the keys. They can let someone talk to an AI version of you, and any one of them can switch it off instantly.

**Who it's for.** Anyone who doesn't want to be "brought back" without permission, families deciding what happens to someone's memory, and AI apps that want to do this the right way.

**Why it matters.** Today the answer to "may this AI imitate my mother?" is whoever has her old messages. DNR makes the answer hers, and makes it enforceable: her memories stay encrypted until the rules say yes, and become unreadable again the moment a pass is revoked.

---

## Try it (3 minutes)

1. **Write your rules.** Sign in with email (no wallet, no crypto needed; the app gives your new wallet testnet gas). Choose what an AI may use, who may hear it, and which heirs speak for you.
2. **Stop checking in.** Your heartbeat line flatlines when you miss your check-in window.
3. **Heirs confirm.** Enough heirs light their candles (say 2 of 3) and the record becomes a headstone. This can never be undone.
4. **Grant a pass.** An heir issues a time-limited summoning pass to one person or app.
5. **The séance.** The pass holder talks to the persona, built only from memories the person sealed and only within the rules they set. Every reply is signed *"Synthetic recreation, consented under Pass #N"*.
6. **Revoke.** Any single heir blows out the candle. The persona stops mid-sentence and the memories can't be decrypted again.

`/demo` puts the estate and the séance side by side so you can watch a revoke silence the persona on one screen.

---

## For AI builders: one check before you imitate someone

DNR ships an MCP server that any assistant can call: *"may I recreate person #4 for a private chat?"* It reads the answer from the public contracts, with no account and no API key.

```json
{ "mcpServers": { "dnr": { "command": "npx", "args": ["-y", "do-not-resurrect-mcp"] } } }
```

Tools: `check_consent`, `verify_pass`, `export_rules_odrl` (the rules as W3C ODRL), and `fetch_memories` for pass holders. Details in [mcp-server/README.md](mcp-server/README.md).

---

## How it works

Five pieces that were never meant to go together, stitched into one body:

| Part | What it does | Built with |
|---|---|---|
| **The body**: consent record | Your rules, heartbeat and heirs, in a token you can't sell or give away while alive. Becomes permanent at death. | Solidity, OpenZeppelin, ERC-721 + ERC-5192 |
| **The keys**: summoning passes | Time-limited, scoped, revocable by any heir. The single source of truth for "may this reader see this?" | Solidity |
| **The heart**: sealed memories | Encrypted in your browser before upload. The key is released only when the contract says the reader holds a valid pass, checked on every request. Our server never has the key or the plaintext. | AES-256-GCM (WebCrypto), Lighthouse Kavach, Supabase Storage |
| **The voice**: the persona | Speaks only from released memories, only while the pass holds, re-checked every 2 seconds mid-stream. | Google Gemini, browser speech |
| **The nerves**: MCP | Lets any AI app check consent before it acts. | MCP SDK, viem |

```mermaid
graph LR
    You[You, while alive] -->|rules, heirs| CT[Consent record]
    You -->|encrypt in browser| Store[(Encrypted memories)]
    Heirs -->|confirm death, grant / revoke| SP[Summoning pass]
    Reader[Pass holder or AI app] -->|ask for key| Kavach[Key custody]
    Kavach -->|hasValidPass?| SP
    Reader -->|decrypt locally| Store
    AI[Any MCP assistant] -->|check_consent| CT
```

**Honest trust note:** Kavach splits the key into 5 shards and enforces the on-chain rule with no owner, so nobody (including whoever sealed it) can bypass or loosen it. All shards are held by Lighthouse, so Lighthouse is a trusted custodian; this is not decentralized threshold encryption. Details: [docs/VAULT_DESIGN.md](docs/VAULT_DESIGN.md).

**Own voice (optional):** the owner reads a consent sentence aloud; the recording is sealed in the vault like any memory. A séance with the voice scope speaks replies in that voice with Chatterbox (Resemble AI, MIT), an open-source zero-shot model: no voice model is ever trained or kept, so there is nothing to delete when a pass ends. Without the voice scope, a stock browser voice is used.

**Provenance (optional):** every voice reply carries Content Credentials (C2PA) saying it is AI-generated and naming its pass and consent record, and its manifest hash is written on chain, accepted only while the pass is valid. Anyone can check a recording at `/verify-recording`.

**IPFS storage (optional):** sealed ciphertext is pinned to IPFS (Pinata), and the owner records each token's vault index CID on chain. Supabase becomes a cache; the vault still opens if it is wiped.

**Private rules (optional):** an owner can keep their rules off the public chain. Only a Poseidon commitment is stored; the rules and their salt are sealed for the owner and heirs (Kavach releases them only to `canReadRules`). An heir who proposes a pass proves in zero knowledge, in the browser, that the request fits the rules (Noir circuit, UltraHonk verifier on chain). A pass, once granted, is public and shows what it allows.

**Post-quantum signature (optional):** an owner can sign their consent record with ML-DSA-65 (FIPS 204), derived in the browser from one wallet signature, and anchor it on chain; anyone can check it at `/verify/{id}`. This protects the *record of consent* against a future quantum forger. **The vault itself is still classical**: Kavach's key release and every wallet signature use secp256k1 ECDSA.

---

## How we used Kiro

Everything below is in the repo; open the files.

- **Specs** ([`.kiro/specs/`](.kiro/specs)): five specs in EARS notation, one per part: consent token, summoning pass, vault gate, MCP server, séance UI. The consent token spec defines the correctness properties (soulbound while alive, no resurrection, M-of-N threshold, heartbeat grace) that became the Foundry invariant tests in [`contracts/test/`](contracts/test).
- **Steering** ([`.kiro/steering/`](.kiro/steering)): `tech.md` locks the stack and records why each piece changed (Lit → Kavach, AWS → Supabase and Gemini); `contracts-security.md` sets checks-effects-interactions and access rules; `ui-theme.md` defines how each life state must look (ECG, flatline, candles, headstone, snuffed candle).
- **Hooks** ([`.kiro/hooks/`](.kiro/hooks)): `solidity-guard` formats and runs `forge test` on every contract save; `abi-sync` rebuilds contracts and regenerates the ABIs used by the web app and MCP server; `devlog` appends to [`docs/DEVLOG.md`](docs/DEVLOG.md).
- **MCP** ([`.kiro/settings/mcp.json`](.kiro/settings/mcp.json)): Kiro runs DNR's own MCP server, so it can query live consent and passes on Sepolia while working on the code.

More: [docs/HOW_WE_USED_KIRO.md](docs/HOW_WE_USED_KIRO.md).

---

## Run it locally

Needs [Bun](https://bun.sh) and, for contracts, [Foundry](https://getfoundry.sh).

```bash
git clone --recurse-submodules https://github.com/kapish505/DNR.git
cd DNR && bun install
cp web/.env.example web/.env      # fill in the free keys listed inside
cd web && bun run dev             # http://localhost:3000
```

Free services it uses: Privy (email login), Supabase Storage (ciphertext), Google Gemini (persona), Upstash Redis (needed on Vercel only). Hosting guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### Tests

```bash
forge test                                   # contracts: unit, fuzz, invariant
cd web && bunx vitest run                    # vault gate unit and property tests
cd web && bunx playwright test               # API security tests against the live contracts, plus UI
cd mcp-server && bunx vitest run             # MCP tools with mocked chain
```

---

## Deployed contracts

| Contract | Address (Ethereum Sepolia) | Deploy block |
|---|---|---|
| ConsentToken | [`0x1e69794e742D031a1536c7d037bd303aA28DD510`](https://sepolia.etherscan.io/address/0x1e69794e742D031a1536c7d037bd303aA28DD510#code) | 12222026 |
| SummoningPass | [`0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae`](https://sepolia.etherscan.io/address/0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae#code) | 12222028 |
| EstateAccount (ERC-6551 implementation) | [`0x68Cf6166bA0dF606ED99f7d74B77dDd264743A8d`](https://sepolia.etherscan.io/address/0x68Cf6166bA0dF606ED99f7d74B77dDd264743A8d#code) | 12220797 |
| DnrRegistry (vault index CIDs, recording provenance) | [`0xAFfF96E7BB6cE2181c8a13BEAE9D0f1D54c69a50`](https://sepolia.etherscan.io/address/0xAFfF96E7BB6cE2181c8a13BEAE9D0f1D54c69a50#code) | |
| PrivateRulesVerifier (UltraHonk, spec 11) | [`0x0A6fdeD21a9C9a3Afb7Ac43cB393ae4c28fD5Bb6`](https://sepolia.etherscan.io/address/0x0A6fdeD21a9C9a3Afb7Ac43cB393ae4c28fD5Bb6#code) | 12222027 |

Death attestations use EAS at `0xC2679fBD37d54388Ce493F1DB75320D236e1815e` with DNR's schema `0x348ad19b2a29d413940566fbba6698b8b7235aec471b4ca8723fa54f9bef96ae` (`address consentToken,uint256 tokenId`).

Source-verified on Etherscan and Sourcify (Solidity 0.8.28, optimizer 200 runs). Deployment record: [`deployments/sepolia.json`](deployments/sepolia.json).

---

## Not in scope (yet)

- Mainnet: testnet only until audited.
- Legal force: a consent record isn't a will. Talk to a lawyer.
- Voice cloning: the persona uses a stock browser voice, never a copy of the person's.
- Real liveness signals: check-ins are manual.

Business model and roadmap: [docs/STARTUP.md](docs/STARTUP.md). Threat model: [docs/SECURITY.md](docs/SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
