# Consent Token Requirements

## Introduction

As a person concerned about posthumous AI recreation, I want to register my consent rules on-chain so that only authorized parties can access my data after death, within boundaries I specify while alive.

The ConsentToken is an ERC-721 NFT implementing ERC-5192 (soulbound when ALIVE, unlocked when DECEASED). It stores consent rules, tracks heartbeat liveness, and transitions to DECEASED when M-of-N heirs attest after a missed heartbeat.

## Requirements

## Requirements

### R1: Token Minting and Locking

**User Story**: As a living person, I want to mint a consent token that cannot be transferred while I'm alive, so my identity remains bound to me.

**AC1.1**: WHEN a user calls `mintConsentToken()` with valid parameters, THE SYSTEM SHALL create an ERC-721 token with state = ALIVE.

**AC1.2**: WHEN a consent token is minted, THE SYSTEM SHALL lock the token (non-transferable) per ERC-5192 and emit a `Locked` event.

**AC1.3**: WHEN the token state is ALIVE, THE SYSTEM SHALL revert any transfer attempt with `TokenLocked` error.

---

### R2: Consent Rules Storage

**User Story**: As a token owner, I want to specify my consent rules on-chain so they are immutable and publicly verifiable.

**AC2.1**: WHEN minting a consent token, THE SYSTEM SHALL require:
- `scopes`: array of strings (e.g., ["text", "voice", "likeness"])
- `audience`: enum (FAMILY_ONLY, ANYONE, DO_NOT_RESURRECT)
- `purpose`: enum (PRIVATE, COMMERCIAL)
- `expiry`: uint256 Unix timestamp

**AC2.2**: WHEN `getConsentRules(tokenId)` is called, THE SYSTEM SHALL return all stored rules.

**AC2.3**: WHEN minting with `audience = DO_NOT_RESURRECT`, THE SYSTEM SHALL store this value on-chain.

---

### R3: Heartbeat Mechanism

**User Story**: As a token owner, I want to send regular heartbeats to prove I'm alive, so control doesn't transfer to heirs prematurely.

**AC3.1**: WHEN a consent token is minted, THE SYSTEM SHALL initialize `lastHeartbeat = block.timestamp` and `heartbeatInterval` (configurable, default 60 seconds).

**AC3.2**: WHEN the owner calls `heartbeat(tokenId)` and state is ALIVE, THE SYSTEM SHALL update `lastHeartbeat = block.timestamp` and emit `Heartbeat(tokenId, timestamp)`.

**AC3.3**: WHEN `block.timestamp - lastHeartbeat > heartbeatInterval`, THE SYSTEM SHALL consider the heartbeat missed.

---

### R4: Heir Attestation and State Transition

**User Story**: As an heir, I want to attest the token owner's death on-chain, so the token can transition to DECEASED after M-of-N confirmations.

**AC4.1**: WHEN minting a consent token, THE SYSTEM SHALL require an array of heir addresses and a threshold M ≤ N.

**AC4.2**: WHEN an heir calls `attestDeath(tokenId)` and heartbeat is missed and state is ALIVE, THE SYSTEM SHALL increment `attestationCount` and emit `DeathAttestation(tokenId, heir, timestamp)`.

**AC4.3**: WHEN `attestationCount >= M` and heartbeat is missed, THE SYSTEM SHALL transition state to DECEASED, unlock the token, and emit `Unlocked(tokenId)` and `StateChanged(tokenId, DECEASED)`.

**AC4.4**: WHEN state transitions to DECEASED, THE SYSTEM SHALL never transition back to ALIVE.

---

### R5: Heir-Only Control After Death

**User Story**: As an heir, I want exclusive control over summoning passes after death, so only the heir group can authorize access.

**AC5.1**: WHEN a consent token is in DECEASED state, THE SYSTEM SHALL restrict `mintPass()` and `revokePass()` calls to designated heirs only.

**AC5.2**: WHEN a non-heir calls `mintPass()` or `revokePass()` on a DECEASED token, THE SYSTEM SHALL revert with `UnauthorizedHeir`.

---

## Correctness Properties

### P1: Soulbound While Alive
**FORALL** consent tokens in ALIVE state, `transferFrom(from, to, tokenId)` **SHALL** revert.

### P2: No Resurrection
**FORALL** consent tokens in DECEASED state, the state **SHALL** remain DECEASED forever, and `locked(tokenId)` **SHALL** return false.

### P3: Attestation Threshold Required
**GIVEN** a token with M-of-N heir configuration, **WHEN** fewer than M heirs have attested, **THEN** state **SHALL** remain ALIVE (even if heartbeat is missed).

### P4: Heartbeat Grace Period
**GIVEN** a token in ALIVE state, **WHEN** `block.timestamp - lastHeartbeat <= heartbeatInterval`, **THEN** heirs **SHALL NOT** be able to transition the token to DECEASED.

### P5: Heir-Only Control After Death
**GIVEN** a token in DECEASED state, **WHEN** a non-heir attempts to mint a summoning pass, **THEN** the call **SHALL** revert with `UnauthorizedHeir` error.

### P9: Heir Group Exclusive Control When Deceased
**GIVEN** a consent token in DECEASED state, **THEN** only the designated heir group **SHALL** have control permissions (mint/revoke passes, update rules if implemented), and the original owner **SHALL NOT** retain any control.

---

## Test Coverage Requirements

- Unit tests for all external functions
- Fuzz tests for time-based logic (heartbeat intervals, attestation timing)
- Invariant tests for state transition rules (P1-P5, P9)
- Edge cases: exactly M attestations, heartbeat at boundary, zero heirs, DO_NOT_RESURRECT audience
