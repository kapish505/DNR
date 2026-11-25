# Security Model & Threat Analysis

> **Vault update (2026-11-22):** Lit Protocol was replaced by Lighthouse Kavach key custody. Sections below that describe Lit Actions, PKPs, `decrypt.js`, TEEs or dual-RPC checks are superseded. The current, live-verified design and its trust model are in [VAULT_DESIGN.md](VAULT_DESIGN.md).

## Overview

Do Not Resurrect (DNR) is a consent layer for AI afterlife recreation. Security is paramount because:
- Decisions made after death cannot be appealed
- Heirs control access to deceased person's data
- AI apps must respect consent boundaries

## Threat Model

### T1: False Death Declaration

**Threat:** Malicious heirs attest death while person is alive to gain control.

**Mitigations:**
1. **Missed heartbeat required:** Heirs cannot attest unless `block.timestamp > lastHeartbeat + interval`
2. **M-of-N threshold:** Requires 2+ heirs to agree (configurable at mint)
3. **Heartbeat grace period:** Person has full interval to send heartbeat
4. **Irreversible transition:** Once DECEASED, cannot return to ALIVE (prevents flip-flopping)

**Residual Risk:** If all M heirs collude AND person misses heartbeat, attestation succeeds. This is by design—the system cannot detect actual death, only heartbeat absence + heir consensus.

**Code:** `ConsentToken.attestDeath()` checks `isHeartbeatMissed()` before accepting attestation.

---

### T2: Malicious Heir Abuses Access

**Threat:** After death, heir mints passes with excessive scope/expiry or grants to unauthorized parties.

**Mitigations:**
1. **On-chain consent rules:** Pass minting validates `requestedScope ⊆ consentScope`, `requestedAudience ≤ consentAudience`, `requestedPurpose ≤ consentPurpose`
2. **Time-limited passes:** Every pass has `expiry` timestamp checked on-chain at `isValid()` call
3. **Any heir can revoke:** All designated heirs can revoke any pass, providing checks & balances
4. **Immutable consent:** Heirs cannot change original consent rules after death
5. **Public audit log:** All pass mints/revokes emit events, creating transparent record

**Residual Risk:** Heir can mint many short-lived passes or revoke legitimate passes. This is unavoidable—heirs have control post-death per the consent model.

**Code:** `SummoningPass.mintPass()` enforces rule validation, `revokePass()` allows any heir to revoke.

---

### T3: RPC Endpoint Lies About Pass Validity

**Threat:** Malicious RPC returns `isValid() = true` for revoked/expired pass, allowing unauthorized decryption.

**Mitigations:**
1. **Trust-minimized Lit Action:** `decrypt.js` calls TWO independent RPCs and requires agreement:
   ```javascript
   const [rpc1, rpc2] = await Promise.all([fetch(MANIFEST.rpc1, ...), fetch(MANIFEST.rpc2, ...)])
   if (rpc1.result !== rpc2.result) throw new Error('rpc_disagreement')
   ```
2. **RPC endpoints pinned in MANIFEST:** Cannot be changed at runtime (part of action CID)
3. **VaultGate re-checks:** API calls `isValid()` before serving request, independent of Lit Action
4. **No caching:** Pass validity is checked on EVERY request

**Residual Risk:** If BOTH RPCs are compromised or collude, they could lie. Mitigate by choosing diverse RPC providers (e.g., Alchemy + Infura).

**Code:** `lit-actions/decrypt.js` lines 45-70 implement two-RPC validation.

---

### T4: Replay Attack

**Threat:** Attacker intercepts valid decrypt request and replays it to fetch data multiple times.

**Mitigations:**
1. **Challenge-response with timestamp:** Client generates `challenge = "dnr-vault-access-" + timestamp`, signs it
2. **60-second freshness window:** Lit Action rejects challenges older than 60 seconds
3. **Single-use nonce (future):** Can add nonce tracking to prevent reuse
4. **Pass expiry:** Even replayed requests fail after pass expires

**Residual Risk:** Within 60-second window, request can be replayed. This is acceptable—data key can decrypt one file, and file access is rate-limited separately.

**Code:** `decrypt.js` lines 35-40 check `challengeTimestamp` freshness.

---

### T5: Faucet Abuse

**Threat:** Attacker creates many Privy accounts to drain faucet ETH.

**Mitigations:**
1. **Privy authentication:** Verifies email ownership before drip
2. **Rate limit per Privy user:** One drip per user per hour
3. **Balance check:** Only drip if balance < 0.002 ETH
4. **Small drip amount:** 0.01 ETH per request (enough for ~20 txs)
5. **Server-side verification:** Privy token verified on backend, cannot be forged
6. **Logging:** All drips logged with Privy userId + tx hash

**Residual Risk:** Sophisticated attacker with many email accounts can drain slowly. Monitor faucet balance and rate of drips. Use CAPTCHA or SMS verification for production.

**Code:** `web/src/app/api/faucet/route.ts` implements rate limiting and balance checks.

---

### T6: Man-in-the-Middle on Lit Action

**Threat:** Attacker intercepts Lit Action execution and modifies gate logic.

**Mitigations:**
1. **Immutable CID:** Action identified by IPFS CID computed from source. Changing source changes CID.
2. **Group permission:** Only actions with CID in group can execute. Attacker's modified action has different CID → permission denied.
3. **TLS to Lit endpoint:** All communication with Lit API over HTTPS
4. **No client-side action modification:** Action source is fixed, client cannot alter it

**Residual Risk:** If Lit Protocol infrastructure is compromised, actions could be tampered. This is the trust assumption for using Lit. Verify Lit's TEE attestations for production.

**Code:** `web/src/lib/lit-client.ts` computes CID locally to verify it matches expected.

---

### T7: Storage Tampering (S3)

**Threat:** Attacker modifies encrypted ciphertext or wrapped keys in S3.

**Mitigations:**
1. **Wrapped keys useless without valid pass:** Even if wrapped key is stolen, decrypt.js verifies pass before unwrapping
2. **Ciphertext integrity:** AES-GCM provides authenticated encryption (authTag prevents tampering)
3. **Signed manifest (future):** Add signature over `{ ciphertext, wrappedKey, scope }` to detect tampering

**Residual Risk:** Attacker with S3 write access could delete data (DoS). Use S3 versioning and backups. Cannot forge access because wrapped key is encrypted to PKP.

**Code:** Envelope encryption in `web/src/app/api/vault/encrypt/route.ts` uses AES-GCM for integrity.

---

## Security Properties

### P1: Only Valid Pass Can Decrypt

**Property:** For any ciphertext encrypted under PKP K, decryption succeeds IF AND ONLY IF:
1. Requester presents valid summoning pass (not revoked, not expired, consent token DECEASED)
2. Requester signs challenge with grantee's private key
3. Requested scope is in pass scopes
4. Challenge is fresh (<60 seconds old)

**Verification:** Property test in `mcp-server/src/index.test.ts` verifies no invalid pass yields memories.

---

### P2: Heirs Cannot Change Consent Rules

**Property:** After consent token is minted, the rules `(scopes, audience, purpose, expiry)` are immutable.

**Code:** No functions in `ConsentToken.sol` allow modifying `_consentRules[tokenId]` after mint.

---

### P3: State Transition is One-Way

**Property:** `ALIVE → DECEASED` is irreversible. Once DECEASED, token stays DECEASED forever.

**Code:** `attestDeath()` sets `state = DECEASED` but no function sets it back to ALIVE.

**Verification:** Invariant test P2 in `ConsentTokenInvariant.t.sol`.

---

### P4: Pass Validity is Single Source of Truth

**Property:** `SummoningPass.isValid(passId)` is the authoritative check. All systems (VaultGate, Lit Action, MCP) call it.

**Code:** `decrypt.js` calls `isValid()` on-chain. VaultGate calls `isValid()` before serving. MCP server calls `isValid()` before fetch.

---

## Deployment Security Checklist

- [ ] Deploy to Ethereum Sepolia (not mainnet until audited)
- [ ] Verify contracts on Etherscan
- [ ] Pin RPC endpoints in Lit Actions (no user-supplied RPCs)
- [ ] Use diverse RPC providers (Alchemy + Infura or equivalent)
- [ ] Enable S3 versioning and lifecycle policies
- [ ] Set up AWS CloudWatch alarms for S3 access patterns
- [ ] Rotate Privy app secret monthly
- [ ] Monitor faucet balance and drip rate
- [ ] Set up Sentry for error tracking
- [ ] Enable rate limiting on all API routes (100 req/min per IP)
- [ ] Add CAPTCHA to faucet if abuse detected
- [ ] Run Slither on contracts and address findings
- [ ] Conduct external security audit before mainnet
- [ ] Create incident response plan for revoked pass scenarios

---

## Reporting Security Issues

If you discover a security vulnerability, please email **security@dnr.example.com** (do not open public issue).

Include:
- Description of vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

We will respond within 48 hours and provide a fix timeline.

---

## References

- [Lit Protocol Security](https://developer.litprotocol.com/architecture/verification/attestation)
- [EIP-5192: Minimal Soulbound NFTs](https://eips.ethereum.org/EIPS/eip-5192)
- [OWASP Smart Contract Security](https://owasp.org/www-project-smart-contract-top-10/)
