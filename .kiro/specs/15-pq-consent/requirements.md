# Spec 15: Post-quantum consent signature

## Introduction

As a person writing my rules, I want my consent record signed with a post-quantum signature, so that a future quantum computer cannot forge my consent by breaking my wallet's ECDSA key.

Behind the `pqConsent` flag.

**Library:** `@noble/post-quantum` 0.7.1 (MIT; depends only on @noble/curves, hashes and ciphers 2.4.0). Checked with `npm view` and the project README on 2026-11-27. API: `import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js'`; `keygen(seed32)`, `sign(msg, secretKey)`, `verify(sig, msg, publicKey)`. ML-DSA-65 is FIPS-204 security category 3.

**Honest scope:** this protects the *consent record*, not the data. The vault itself is still classical (AES-256-GCM is fine against quantum attacks, but Kavach's key release and the wallet signatures that gate it use secp256k1 ECDSA). The README says so.

## Requirements

**AC1** (key, no storage): THE SYSTEM SHALL derive the owner's ML-DSA-65 key pair in the browser from a 32-byte seed, `keccak256(wallet signature of "DNR post-quantum consent key v1")`. The same wallet always gets the same key, and nothing secret is stored.

**AC2** (document): THE consent document SHALL be a canonical JSON object: token id, contract, chain id, scopes, audience, purpose, expiry, heirs, threshold and death-proof settings, with keys sorted and no whitespace.

**AC3** (sign): WHEN the owner mints (or later chooses "Sign with a post-quantum key"), THE SYSTEM SHALL sign the document in the browser and publish `{ document, publicKey, signature, algorithm: "ML-DSA-65" }` to IPFS. With `ipfsStorage` off, it goes to Supabase Storage instead.

**AC4** (anchor): THE SYSTEM SHALL store `keccak256(bundle)` in the consent token. ML-DSA SHALL NOT be verified in Solidity (gas cost).

**AC5** (verify): The public verify page, the browser before a séance, and the MCP server SHALL fetch the bundle, check its hash against the token, check that the document matches the token's current rules, and run `ml_dsa65.verify`.

**AC6**: WHEN the rules change while ALIVE, the stored hash SHALL be cleared until the owner signs again, and verifiers SHALL report "rules changed since signing".

## Correctness properties

**P1**: A bundle verifies only if the signature is valid for the document under the bundled key, the document matches the on-chain rules, and the bundle hash matches the token.
**P2**: Flipping any byte of the document, signature or public key makes verification fail.
**P3**: The same wallet derives the same public key every time.
