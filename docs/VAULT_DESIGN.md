# Vault Design

The vault holds a person's memories so that they can be read **only** by someone holding a valid summoning pass, and only while that pass is valid.

## The rule

Every vault key is released under exactly one condition, evaluated on-chain at the moment of each request:

```
SummoningPass.hasValidPass(requester, consentTokenId, keccak256(scope)) == true
```

`hasValidPass` is true when the requester holds at least one pass for that consent token that is valid by `isValid()` (exists, not revoked, not expired, person DECEASED) and includes the scope. `isValid()` stays the single source of truth; `hasValidPass` only adds the grantee and scope lookup.

The scope is passed as its keccak256 hash because Kavach's condition language has no string type.

## Components

| Piece | Role |
|---|---|
| `SummoningPass.hasValidPass` | On-chain rule (Ethereum Sepolia) |
| Lighthouse Kavach | Holds the key as 5 shards (any 3 recover it); releases shards only if the rule holds for the signer |
| Browser (owner) | Generates the key, encrypts memories with AES-256-GCM, seals the key in Kavach |
| Browser (grantee) / MCP server | Recovers the key from Kavach, decrypts locally |
| `/api/vault/seal` | Verifies and stores ciphertext in Supabase Storage |
| `/api/vault/sealed` | Hands ciphertext to the grantee of a valid pass |
| Supabase Storage | Ciphertext and manifests only (private bucket) |

Code: `web/src/lib/vault/` (condition, crypto, Kavach wrapper, flows) and `mcp-server/src/vault.ts`.

## Sealing (owner, while ALIVE)

1. `kavach.generate()` creates a 32-byte key and 5 shards.
2. `kavach.accessControl(..., keyShards, 'ACCESS_CONDITIONS')` stores the shards under the rule. This mode sets the vault owner to the zero address: **nobody, including the person who sealed it, can bypass or change the rule afterwards** (verified live).
3. Memories are encrypted in the browser with AES-256-GCM.
4. The owner signs `dnr-seal|tokenId|scope|vaultId|sha256(ciphertext)|issuedAt` and uploads.
5. `/api/vault/seal` checks the signature is fresh and from the token owner, the token is ALIVE, the scope is consented, and **reads the stored rule back from Kavach**, rejecting anything other than the exact rule with a zero owner. Then it stores the ciphertext.

## Opening (grantee of a valid pass)

1. `/api/vault/nonce` issues a single-use nonce (Upstash Redis in production).
2. The grantee signs the challenge; `/api/vault/sealed` checks the nonce, that the signer is the pass grantee, `isValid(passId)`, and the scope, then returns the ciphertext.
3. The grantee signs Kavach's auth message; Kavach evaluates `hasValidPass` for that address on Sepolia and releases 3 shards only if it is true.
4. The key is reconstructed and the ciphertext decrypted locally, after an integrity check.

The server never holds keys or plaintext. The seance sends released memories to Gemini as part of the prompt, which is the purpose of the pass.

## Revocation

Kavach evaluates the rule on every request, so a revoked or expired pass is denied immediately. A key already recovered by a browser tab stays in that tab's memory; this is true of any scheme that lets a client decrypt.

## Trust model

- **Your server cannot read memories.** It stores ciphertext and never receives keys.
- **Lighthouse can.** Kavach's 5 shard endpoints are all served from `encryption.lighthouse.storage`, a single operator. Lighthouse is the trusted key custodian; this is not decentralized threshold encryption.
- **The rule cannot be weakened.** The vault has no owner, and the server rejects any seal whose stored rule differs.

## Verified live (2026-11-22, Sepolia: consent token 0, pass 0)

| Check | Result |
|---|---|
| Grantee before any pass exists | Denied |
| Owner (sealer) under the rule | Denied |
| Grantee with a valid pass | Key released |
| Stranger while the pass is valid | Denied |
| Owner (sealer) while the pass is valid | Denied |
| Grantee after the pass is revoked | Denied |
| Owner tries to loosen the rule after sealing | Refused |

## Why not Lit or TACo

- **Lit Protocol** (the original design) requires prepaid credits.
- **TACo** was evaluated first: its docs say the network is offline pending a relaunch, and its network hosts no longer resolve in DNS, so nothing could be decrypted.
