# VaultGate Requirements

> **Design change (2026-11-22):** The vault no longer uses Lit Protocol. Keys are held by Lighthouse Kavach under the single rule `SummoningPass.hasValidPass(reader, consentTokenId, keccak256(scope)) == true`, sealed with no owner; encryption and decryption happen client-side and the server stores ciphertext only. Requirements that name Lit Actions, PKPs or `decrypt.js` are satisfied by that rule instead. The correctness properties below are unchanged and were verified live (see `docs/VAULT_DESIGN.md`).

## Overview

API service that returns decrypted data keys only when a valid summoning pass exists on-chain and the caller proves they are the grantee. Enforces real-time revocation by checking pass validity on every request.

## Functional Requirements (EARS Notation)

### Data Key Request

**WHEN** a client calls `GET /vault/dataKey?passId={passId}`  
**AND** provides a signature proving they control the grantee address  
**THEN** the system **SHALL**:
1. Verify the signature matches the grantee address for `passId`
2. Call `SummoningPass.isValid(passId)` on-chain
3. **IF** valid, decrypt and return the data key for the associated consent token's PKP
4. **IF** invalid, return HTTP 403 with `PassInvalid` error

**INVARIANT**: A data key **SHALL NEVER** be returned if `isValid(passId)` is false

### Signature Verification

**WHEN** a client requests a data key  
**THEN** the request **SHALL** include:
- `passId`: the summoning pass token ID
- `signature`: EIP-191 or EIP-712 signature of a challenge message
- `challenge`: recent timestamp or nonce to prevent replay

**WHEN** verifying the signature  
**THEN** the system **SHALL**:
- Recover the signer address from the signature
- Compare it to `SummoningPass.ownerOf(passId)`
- Reject the request if they do not match

**INVARIANT**: Only the grantee address **SHALL** be able to retrieve the data key

### On-Chain Validity Check

**WHEN** processing a data key request  
**THEN** the system **SHALL** call `SummoningPass.isValid(passId)` **BEFORE** decrypting any data

**INVARIANT**: Validity **SHALL** be checked on every request (no caching of validity status)

**WHERE** `isValid(passId)` returns false  
**THEN** the request **SHALL** be denied immediately with HTTP 403

### Revocation Enforcement

**WHEN** a summoning pass is revoked on-chain  
**THEN** the next `isValid(passId)` call **SHALL** return false  
**AND** all subsequent VaultGate requests using that passId **SHALL** fail

**INVARIANT**: Revocation **SHALL** cut access within one block confirmation time (no stale data keys)

### Decryption via Lit Protocol

**WHEN** a valid pass is verified  
**THEN** VaultGate **SHALL**:
1. Identify the PKP associated with the consent token
2. Execute the approved Lit Action for that PKP
3. Pass the `passId` and consent rules as parameters to the Lit Action
4. The Lit Action **SHALL** independently verify `isValid(passId)` on-chain
5. If valid, the Lit Action **SHALL** call `Lit.Actions.Decrypt` and return the plaintext data key
6. VaultGate **SHALL** return the data key to the client over HTTPS

**INVARIANT**: The Lit Action **SHALL** be the only code authorized to call `Lit.Actions.Decrypt` for the PKP

**WHERE** the Lit Action's on-chain check fails  
**THEN** decryption **SHALL** abort with an error

### Data Retrieval (Encrypted Files)

**WHEN** a client has a valid data key  
**THEN** the client **MAY** use it to:
1. List encrypted file metadata from S3 (scoped to the consent token)
2. Download encrypted ciphertext blobs from S3
3. Decrypt them locally using the data key

**INVARIANT**: S3 stores only ciphertext; VaultGate never returns plaintext files directly

**WHERE** consent rules specify scopes (voice, text, likeness)  
**THEN** file metadata **SHALL** be tagged with scopes  
**AND** only files matching the pass's allowed scopes **SHALL** be accessible

### Rate Limiting and Abuse Prevention

**WHEN** requests exceed a threshold (e.g., 100 requests/minute per grantee)  
**THEN** the system **SHALL** return HTTP 429 (Too Many Requests)

**WHEN** repeated invalid pass attempts occur from the same IP  
**THEN** the system **MAY** implement temporary IP-based throttling

### Audit Logging

**WHEN** a data key is successfully retrieved  
**THEN** the system **SHALL** log:
- Timestamp
- `passId`
- Grantee address
- Associated consent token ID
- Scopes accessed

**WHEN** a request is denied  
**THEN** the system **SHALL** log:
- Timestamp
- `passId`
- Attempted grantee address
- Denial reason (invalid pass, signature mismatch, expired, revoked)

**INVARIANT**: Logs **SHALL** be append-only and tamper-evident

## Non-Functional Requirements

### Security

**INVARIANT**: VaultGate **SHALL** verify pass validity on-chain for every request

**INVARIANT**: Data keys **SHALL** be transmitted only over HTTPS (TLS 1.3+)

**INVARIANT**: VaultGate **SHALL NOT** cache pass validity status across requests

**WHEN** handling private keys or secrets  
**THEN** the system **SHALL** use secure key management (AWS KMS, HashiCorp Vault, or equivalent)

### Performance

**WHEN** checking pass validity  
**THEN** the on-chain call **SHOULD** complete within 2 seconds (Ethereum Sepolia RPC)

**WHEN** decrypting via Lit Protocol  
**THEN** the Lit Action execution **SHOULD** complete within 5 seconds

### Availability

**WHERE** VaultGate is down  
**THEN** grantees **SHALL NOT** be able to access data (acceptable: this is an oracle dependency)

**WHERE** Lit Protocol is down  
**THEN** decryption **SHALL** fail gracefully with HTTP 503 (Service Unavailable)

### Documentation

**WHEN** deploying VaultGate  
**THEN** API documentation **SHALL** include:
- Endpoint schemas (OpenAPI/Swagger)
- Signature format examples (EIP-191/EIP-712)
- Error codes and meanings

## Interface Specification

### VaultGate Interface (Abstract)

```typescript
interface VaultGate {
  /**
   * Retrieve the data key for a consent token if the pass is valid
   * @param passId - Summoning pass token ID
   * @param granteeSignature - Proof of grantee address control
   * @returns Data key (AES-256 key) or error
   */
  getDataKey(passId: bigint, granteeSignature: Signature): Promise<DataKey>;

  /**
   * List encrypted files accessible under this pass
   * @param passId - Summoning pass token ID
   * @param granteeSignature - Proof of grantee address control
   * @returns Array of file metadata (id, scope, size, uploadDate)
   */
  listFiles(passId: bigint, granteeSignature: Signature): Promise<FileMetadata[]>;
}
```

**INVARIANT**: Any implementation (Lit Protocol or AWS KMS fallback) **SHALL** satisfy this interface

## Correctness Properties (Property-Based Testing)

### Property 1: No Valid Pass, No Data Key
**FORALL** requests with `passId`  
**IF** `SummoningPass.isValid(passId)` returns false  
**THEN** `getDataKey(passId, ...)` **SHALL** reject with HTTP 403

### Property 2: Grantee-Only Access
**FORALL** requests with `passId`  
**IF** the signature does not recover to `SummoningPass.ownerOf(passId)`  
**THEN** `getDataKey(passId, ...)` **SHALL** reject with HTTP 403

### Property 3: Revocation Propagation
**GIVEN** a valid pass at time T  
**WHEN** the pass is revoked on-chain at time T+1  
**THEN** for all requests at time T+2 or later, `getDataKey(passId, ...)` **SHALL** fail

### Property 4: Scope Filtering
**FORALL** files returned by `listFiles(passId, ...)`  
**THEN** each file's scope **SHALL** be within the pass's allowed scopes

### Property 5: No Caching Vulnerability
**WHEN** `isValid(passId)` transitions from true to false  
**THEN** the next `getDataKey(passId, ...)` call **SHALL** reflect the new state (no stale success)

## Test Coverage Requirements

- Unit tests for signature verification (valid, invalid, wrong grantee)
- Integration tests with mock on-chain pass contract
- End-to-end tests with Lit Protocol Chipotle testnet
- Fuzz tests for timestamp boundaries (expiry, revocation timing)
- Security tests: replay attacks, signature malleability, pass ID spoofing
- Load tests: verify rate limiting under high request volume
