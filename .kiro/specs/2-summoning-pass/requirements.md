# Summoning Pass Requirements

## Introduction

As an heir of a deceased person, I want to mint time-limited access passes for specific grantees, so authorized parties can access the deceased's data within the consent boundaries, and I can revoke access at any time.

The SummoningPass is an ERC-721 NFT bound to a grantee address, governed by the consent token's rules. It is non-transferable, time-limited, and can be revoked by any heir. The `isValid()` function is the single source of truth for all off-chain systems.

## Requirements

## Requirements

### R1: Pass Minting with Consent Enforcement

**User Story**: As an heir, I want to mint a summoning pass for a specific grantee within consent boundaries, so they can access data according to the deceased's wishes.

**AC1.1**: WHEN an heir calls `mintPass(consentTokenId, granteeAddress, expiryTimestamp, requestedScopes, requestedAudience, requestedPurpose)`, THE SYSTEM SHALL verify:
- Consent token state is DECEASED
- Caller is a designated heir of that token
- `requestedScopes` ⊆ consent token allowed scopes
- `requestedAudience` ≤ consent token audience
- `requestedPurpose` ≤ consent token purpose
- `expiryTimestamp <= consentToken.expiry`
- `expiryTimestamp > block.timestamp`

**AC1.2**: WHEN all conditions in AC1.1 are met, THE SYSTEM SHALL mint a new summoning pass NFT, bind it to `granteeAddress`, store expiry and scopes on-chain, and emit `PassMinted(passId, consentTokenId, grantee, expiry, scopes)`.

**AC1.3**: WHEN any condition in AC1.1 is violated, THE SYSTEM SHALL revert with a descriptive custom error (e.g., `ConsentRulesViolated`, `NotDeceased`, `UnauthorizedHeir`).

**AC1.4**: WHEN the consent token audience is DO_NOT_RESURRECT, THE SYSTEM SHALL revert any `mintPass()` call with `NoResurrection` error.

---

### R2: Pass Binding and Non-Transferability

**User Story**: As a system designer, I want passes bound permanently to the grantee address, so access cannot be traded or transferred.

**AC2.1**: WHEN a pass is minted, THE SYSTEM SHALL bind the pass to the grantee address specified at mint time.

**AC2.2**: WHEN `ownerOf(passId)` is called, THE SYSTEM SHALL return the grantee address.

**AC2.3**: WHEN any transfer function (`transferFrom`, `safeTransferFrom`) is called on a summoning pass, THE SYSTEM SHALL revert with `PassNonTransferable` error.

**AC2.4**: THE SYSTEM SHALL NOT allow the grantee address to be changed after minting.

---

### R3: Pass Revocation

**User Story**: As an heir, I want to revoke a pass at any time, so I can cut off access if circumstances change.

**AC3.1**: WHEN an heir calls `revokePass(passId)` and the pass exists and the caller is a designated heir of the associated consent token, THE SYSTEM SHALL mark the pass as revoked, emit `PassRevoked(passId, revoker, timestamp)`.

**AC3.2**: WHEN a pass is revoked at time T, THE SYSTEM SHALL ensure `isValid(passId)` returns false for all future times T' > T.

---

### R4: Pass Validity Check

**User Story**: As an off-chain system (VaultGate, MCP server), I want a single on-chain function to check pass validity, so I never have to replicate validity logic.

**AC4.1**: WHEN `isValid(passId)` is called, THE SYSTEM SHALL return true IF AND ONLY IF:
1. The pass exists (has been minted)
2. The pass has not been revoked
3. `block.timestamp <= pass.expiry`
4. The associated consent token is in DECEASED state

**AC4.2**: WHEN any condition in AC4.1 fails, THE SYSTEM SHALL return false.

**AC4.3**: THE SYSTEM SHALL ensure `isValid(passId)` is the only validity logic, and all off-chain systems call this function rather than caching or replicating the checks.

---

### R5: Expiry Enforcement

**User Story**: As a token owner, I want passes to expire automatically at the specified timestamp, so access is time-limited without requiring manual revocation.

**AC5.1**: WHEN `block.timestamp > pass.expiry`, THE SYSTEM SHALL return false from `isValid(passId)`.

**AC5.2**: THE SYSTEM SHALL NOT allow pass expiry to be extended after minting.

---

## Correctness Properties

### P1: No Valid Pass Without Deceased Consent
**FORALL** summoning passes, **IF** `isValid(passId)` returns true, **THEN** the associated consent token **SHALL** be in DECEASED state.

### P2: Revocation is Permanent
**FORALL** summoning passes, **IF** a pass has been revoked at time T, **THEN** for all future times T' > T, `isValid(passId)` **SHALL** return false.

### P3: Expiry is Enforced
**FORALL** summoning passes, **WHEN** `block.timestamp > pass.expiry`, **THEN** `isValid(passId)` **SHALL** return false.

### P4: Rules Never Exceeded
**FORALL** successfully minted passes, **THEN**:
- `pass.scopes` ⊆ `consentToken.allowedScopes`
- `pass.audience` ≤ `consentToken.audience`
- `pass.purpose` ≤ `consentToken.purpose`
- `pass.expiry` ≤ `consentToken.expiry`

### P5: Non-Transferability
**FORALL** summoning passes, `transferFrom(from, to, passId)` **SHALL** always revert.

### P6: Grantee Immutability
**FORALL** summoning passes, `ownerOf(passId)` at time T **SHALL** equal `ownerOf(passId)` at all future times (unless pass is burned).

### P7: DO_NOT_RESURRECT Enforcement
**IF** the consent token audience is DO_NOT_RESURRECT, **THEN** no pass **SHALL** ever be minted for that token, and `mintPass()` **SHALL** revert with `NoResurrection`.

### P8: isValid() is the Only Validity Logic
**FORALL** off-chain systems (VaultGate, MCP server, seance API), **WHEN** checking pass validity, **THEN** the system **SHALL** call `isValid(passId)` on-chain and **SHALL NOT** cache or replicate the validity checks locally.

---

## Test Coverage Requirements

- Unit tests for mint, revoke, isValid under all conditions
- Fuzz tests for expiry boundaries and timestamp edge cases
- Invariant tests for revocation permanence (P2), rule enforcement (P4), DO_NOT_RESURRECT (P7)
- Edge cases: pass expires exactly at block.timestamp, immediate revocation, consent token rules at limits, DO_NOT_RESURRECT audience
