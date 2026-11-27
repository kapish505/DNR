# DNR Architecture

> **Vault update (2026-11-22):** Lit Protocol was replaced by Lighthouse Kavach key custody. Sections below that describe Lit Actions, PKPs, `decrypt.js`, TEEs or dual-RPC checks are superseded. The current, live-verified design and its trust model are in [VAULT_DESIGN.md](VAULT_DESIGN.md).

## System Overview

Do Not Resurrect is a consent-layer system composed of four main components:

1. **Smart Contracts** (Ethereum Sepolia)
2. **VaultGate API** (Lit Protocol integration)
3. **Web UI** (Next.js + Privy)
4. **MCP Server** (AI integration)

## Component Diagram

```
┌───────────────────────────────────────────────────────────────┐
│                         Web UI (Next.js)                      │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────┐   │
│  │ Consent     │  │ Heartbeat    │  │ Estate Management │   │
│  │ Creation    │  │ Management   │  │ (Mint/Revoke)     │   │
│  └─────────────┘  └──────────────┘  └───────────────────┘   │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────┐   │
│  │ Heir        │  │ Seance Chat  │  │ Public Audit Log  │   │
│  │ Attestation │  │ (AI Persona) │  │                   │   │
│  └─────────────┘  └──────────────┘  └───────────────────┘   │
└───────────────┬───────────────────────────────┬───────────────┘
                │                               │
        ┌───────▼──────┐                ┌──────▼───────┐
        │ Privy Auth   │                │ MCP Server   │
        │ (Email→Wallet)│               │ AI Tools     │
        └───────┬──────┘                └──────┬───────┘
                │                               │
        ┌───────▼──────────────────────────────▼────────┐
        │          Ethereum Sepolia (Smart Contracts)       │
        │  ┌──────────────────┐  ┌──────────────────┐  │
        │  │ ConsentToken.sol │  │ SummoningPass.sol│  │
        │  │ (ERC-721+5192)   │  │ (ERC-721)        │  │
        │  │                  │  │                  │  │
        │  │ - mint()         │  │ - mintPass()     │  │
        │  │ - heartbeat()    │  │ - revokePass()   │  │
        │  │ - attestDeath()  │  │ - isValid()      │  │
        │  │ - state: ALIVE   │  │                  │  │
        │  │   /DECEASED      │  │                  │  │
        │  └──────────────────┘  └──────────────────┘  │
        └───────────────────┬──────────────────────────┘
                            │
                ┌───────────▼───────────┐
                │   VaultGate API       │
                │  (Lit Protocol)       │
                │                       │
                │  - getDataKey()       │
                │  - listFiles()        │
                │  - Lit Action:        │
                │    decrypt only if    │
                │    isValid(passId)    │
                └───────────┬───────────┘
                            │
                ┌───────────▼───────────┐
                │ Supabase (Encrypted)  │
                │  Ciphertext Storage   │
                │  - Scoped by rules    │
                │  - PKP-encrypted      │
                └───────────────────────┘
```

## Data Flow: Consent Creation

```
User → Web UI → Privy Auth → Wallet Created
                                    │
                                    ▼
                            ConsentToken.mint()
                                    │
                                    ▼
                    ┌───────────────────────────┐
                    │ Token Minted (ALIVE)      │
                    │ - Locked (ERC-5192)       │
                    │ - Rules stored on-chain   │
                    │ - Heirs designated        │
                    │ - Heartbeat initialized   │
                    └───────────────────────────┘
                                    │
                                    ▼
                            PKP Created (Lit)
                                    │
                                    ▼
                      User Uploads Encrypted Files
                                    │
                                    ▼
                        Files Stored in Supabase
```

## Data Flow: Death Attestation

```
Heartbeat Missed (block.timestamp > lastHeartbeat + interval)
                    │
                    ▼
Heirs Call attestDeath()
                    │
                    ▼
    ┌───────────────────────────────────┐
    │ Attestation Count Incremented     │
    │ If count >= M-of-N threshold:     │
    │   - State → DECEASED              │
    │   - Token Unlocked (ERC-5192)     │
    │   - Control → Heirs               │
    └───────────────────────────────────┘
```

## Data Flow: Summoning & Access

```
Heir Mints Pass
        │
        ▼
SummoningPass.mintPass(grantee, expiry, scopes)
        │
        ├─ Check: token.state == DECEASED ✓
        ├─ Check: caller is heir ✓
        ├─ Check: scopes ⊆ consent.scopes ✓
        ├─ Check: expiry <= consent.expiry ✓
        │
        ▼
Pass Minted (bound to grantee)
        │
        ▼
Grantee Opens Seance Chat
        │
        ▼
MCP Server: verify_pass(passId)
        │
        ├─ Call isValid(passId) on-chain
        │       │
        │       ├─ Check: pass exists ✓
        │       ├─ Check: not revoked ✓
        │       ├─ Check: not expired ✓
        │       ├─ Check: token DECEASED ✓
        │       │
        │       ▼
        │   Returns: true
        │
        ▼
MCP Server: fetch_memories(passId)
        │
        ▼
VaultGate.getDataKey(passId, signature)
        │
        ├─ Verify signature == grantee ✓
        ├─ Call isValid(passId) on-chain ✓
        │
        ▼
Execute Lit Action (PKP)
        │
        ├─ Lit Action re-verifies isValid() ✓
        ├─ Call Lit.Actions.Decrypt()
        │
        ▼
Return Data Key to Grantee
        │
        ▼
Download Encrypted Files from Supabase
        │
        ▼
Decrypt Locally with Data Key
        │
        ▼
AI Persona Responds with Memories
```

## Data Flow: Revocation

```
Heir Calls revokePass(passId)
        │
        ▼
Pass Marked Revoked On-Chain
        │
        ▼
isValid(passId) → false
        │
        ▼
Next VaultGate Request Denied (HTTP 403)
        │
        ▼
AI Persona Goes Silent
```

## Security Guarantees

### Invariants (Enforced by Smart Contracts)

1. **No access while alive**: Token is soulbound (ERC-5192 locked) until DECEASED
2. **M-of-N attestation required**: Death state requires missed heartbeat AND M heir attestations
3. **No resurrection**: DECEASED state is permanent, never transitions back to ALIVE
4. **Pass validity single source of truth**: `isValid(passId)` on-chain is checked on every data access
5. **Revocation is immediate**: Next validity check after revocation always fails
6. **Grantee-only access**: VaultGate verifies signature matches pass grantee address
7. **Consent rules enforced**: Pass parameters must be within consent token limits

### Defense in Depth

```
Access Request
    │
    ├─ Layer 1: Web UI checks pass validity (UX)
    │
    ├─ Layer 2: MCP Server calls isValid() (AI layer)
    │
    ├─ Layer 3: VaultGate calls isValid() (API layer)
    │
    └─ Layer 4: Lit Action calls isValid() (Decryption layer)
                        │
                        ▼
            Only if ALL layers pass:
            Decrypt and return data
```

## Technology Rationale

### Why Ethereum Sepolia?

- Test ETH is easy to obtain, which matters because the app drips gas to every new wallet
- Broadest support across Privy, Lit, viem, Foundry and Etherscan
- 12-second blocks are fast enough: revocation is enforced by `isValid()` reads, not by block speed
- The contracts are plain EVM, so moving to an L2 later is a config change (`web/src/lib/chain.ts`, `RPC_URL`)

### Why Lit Protocol (Chipotle)?

- Decentralized key management via PKPs
- Lit Actions provide programmable decryption (on-chain conditions)
- No single point of failure for key custody
- Chipotle is the current production-ready version (Datil/Naga are experimental)

### Why Privy Embedded Wallets?

- No seed phrases or wallet extensions (UX barrier)
- Email-based authentication (familiar flow)
- Embedded wallets are non-custodial but recoverable
- Backend faucet can auto-drip testnet ETH

### Why ERC-5192 (Soulbound)?

- Non-transferable while alive (cannot be sold or lost)
- Unlockable after death (heirs can transfer to multi-sig if needed)
- Standard interface for wallets/explorers

## Testing Strategy

### Smart Contracts (Foundry)

- **Unit tests**: Every external function, happy path + reverts
- **Fuzz tests**: Time-based logic (heartbeat, expiry), M-of-N thresholds
- **Invariant tests**: State machine (ALIVE→DECEASED), pass validity rules
- **Integration tests**: Multi-contract interactions (ConsentToken + SummoningPass)

### Web UI (Vitest + Playwright)

- **Component tests**: React components with mocked wagmi hooks
- **Integration tests**: Contract calls with local Anvil node
- **E2E tests**: Full user flows (create→heartbeat→attest→mint→chat→revoke)
- **Accessibility tests**: axe-core checks on all pages

### MCP Server (Vitest)

- **Unit tests**: Each tool with mocked on-chain/VaultGate dependencies
- **Integration tests**: Real Ethereum Sepolia testnet calls
- **Property tests**: Scope filtering, ODRL export completeness

### VaultGate (Vitest)

- **Unit tests**: Signature verification, pass validation
- **Integration tests**: Lit Protocol Chipotle testnet
- **Security tests**: Replay attacks, wrong grantee, expired pass

## Deployment Checklist

- [ ] Deploy ConsentToken.sol to Ethereum Sepolia
- [ ] Deploy SummoningPass.sol to Ethereum Sepolia
- [ ] Fund faucet wallet with testnet ETH
- [ ] Configure Privy app and get credentials
- [x] Set up a private Supabase Storage bucket for ciphertext
- [ ] Configure Lit Protocol PKP minting
- [ ] Deploy VaultGate API to cloud provider
- [ ] Build and deploy Next.js web app
- [ ] Build MCP server and register in Kiro
- [ ] Verify contracts on Etherscan
- [ ] Test complete flow end-to-end

## Future Enhancements (Out of Scope for Hackathon)

- ERC-6551 token-bound accounts for heirs
- Fee splitting for commercial use cases
- Post-quantum signature schemes
- Mainnet deployment with governance
- Voice cloning/TTS integration
- Mobile app (React Native)
- IPFS as alternative to Supabase Storage
- ZK proofs for privacy-preserving attestation
