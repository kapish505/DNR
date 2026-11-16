# Consent Token Implementation Tasks

## Status Legend
- `[ ]` Not started
- `[>]` In progress
- `[x]` Complete
- `[-]` Blocked

---

## T1: Contract Scaffold and Data Structures
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: None

### Subtasks
- [ ] Create `ConsentToken.sol` inheriting ERC721 and ERC5192
- [ ] Define `State`, `Audience`, `Purpose` enums
- [ ] Define `ConsentRules` and `HeartbeatConfig` structs
- [ ] Add storage mappings for rules, heartbeat, attestations
- [ ] Define custom errors (TokenLocked, UnauthorizedHeir, InvalidTimestamp, etc.)
- [ ] Define events (ConsentTokenMinted, Heartbeat, DeathAttestation, StateChanged, Locked, Unlocked)

**Acceptance**: Contract compiles with all types and storage defined.

---

## T2: Minting with Rules and Heirs
**Status**: `[ ]`  
**Estimate**: 3 hours  
**Dependencies**: T1

### Subtasks
- [ ] Implement `mintConsentToken()` function
  - Validate expiry > block.timestamp
  - Validate heirThreshold <= heirs.length
  - Validate heirs.length > 0
  - Validate heartbeatInterval >= 60 seconds
  - Mint ERC721 token to msg.sender
  - Store ConsentRules
  - Store HeartbeatConfig with lastHeartbeat = block.timestamp
  - Set state = ALIVE
  - Emit ConsentTokenMinted and Locked
- [ ] Implement `getConsentRules(tokenId)` view function
- [ ] Implement `getHeartbeatConfig(tokenId)` view function

**Acceptance**: Can mint token with all parameters, retrieve rules and config.

---

## T3: Heartbeat Mechanism
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T2

### Subtasks
- [ ] Implement `heartbeat(tokenId)` function
  - Check msg.sender == ownerOf(tokenId)
  - Check state == ALIVE
  - Update lastHeartbeat = block.timestamp
  - Emit Heartbeat event
- [ ] Implement `isHeartbeatMissed(tokenId)` view function
  - Return true if block.timestamp - lastHeartbeat > interval
- [ ] Add access control: revert if non-owner or not ALIVE

**Acceptance**: Owner can send heartbeat, isHeartbeatMissed returns correct value.

---

## T4: Heir Attestation and State Transition
**Status**: `[ ]`  
**Estimate**: 4 hours  
**Dependencies**: T3

### Subtasks
- [ ] Implement `attestDeath(tokenId)` function
  - Check msg.sender is in heirs array
  - Check state == ALIVE
  - Check isHeartbeatMissed(tokenId) == true
  - Check hasAttestedDeath[tokenId][msg.sender] == false
  - Set hasAttestedDeath[tokenId][msg.sender] = true
  - Increment attestationCount
  - Emit DeathAttestation
  - If attestationCount >= heirThreshold, call _transitionToDeceased()
- [ ] Implement internal `_transitionToDeceased(tokenId)` function
  - Set state = DECEASED
  - Emit StateChanged(tokenId, DECEASED)
  - Emit Unlocked(tokenId)
- [ ] Add invariant check: prevent re-attestation by same heir

**Acceptance**: Heirs can attest, state transitions to DECEASED after M-of-N, emits correct events.

---

## T5: ERC-5192 Soulbound Implementation
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T4

### Subtasks
- [ ] Implement `locked(tokenId)` view function
  - Return true if state == ALIVE
  - Return false if state == DECEASED
- [ ] Override `_beforeTokenTransfer()` to enforce locking
  - Allow minting (from == address(0))
  - Allow burning (to == address(0))
  - If state == ALIVE, revert with TokenLocked
  - If state == DECEASED, allow transfer
- [ ] Test transfer reverts when ALIVE
- [ ] Test transfer succeeds when DECEASED

**Acceptance**: Token is non-transferable while ALIVE, transferable when DECEASED.

---

## T6: Unit Tests - Minting and Rules
**Status**: `[ ]`  
**Estimate**: 3 hours  
**Dependencies**: T2

### Test Cases
- [ ] Mint token with valid parameters
- [ ] Mint token emits ConsentTokenMinted and Locked
- [ ] Cannot mint with expiry in past
- [ ] Cannot mint with zero heirs
- [ ] Cannot mint with heirThreshold > heirs.length
- [ ] getConsentRules returns correct values
- [ ] getHeartbeatConfig returns correct values
- [ ] Initial state is ALIVE
- [ ] Initial lastHeartbeat is block.timestamp

**Acceptance**: All minting and rule retrieval tests pass.

---

## T7: Unit Tests - Heartbeat
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T3, T6

### Test Cases
- [ ] Owner can send heartbeat when ALIVE
- [ ] Heartbeat updates lastHeartbeat timestamp
- [ ] Heartbeat emits Heartbeat event
- [ ] Non-owner cannot send heartbeat
- [ ] Cannot heartbeat when DECEASED
- [ ] isHeartbeatMissed returns false within interval
- [ ] isHeartbeatMissed returns true after interval

**Acceptance**: All heartbeat tests pass.

---

## T8: Unit Tests - Attestation and State Transition
**Status**: `[ ]`  
**Estimate**: 4 hours  
**Dependencies**: T4, T6

### Test Cases
- [ ] Heir can attest when heartbeat missed and ALIVE
- [ ] Attest increments attestationCount
- [ ] Attest emits DeathAttestation
- [ ] State transitions to DECEASED after M attestations
- [ ] StateChanged and Unlocked events emitted
- [ ] Non-heir cannot attest
- [ ] Cannot attest when heartbeat not missed
- [ ] Cannot attest when already DECEASED
- [ ] Heir cannot attest twice
- [ ] Exactly M attestations triggers transition (boundary test)
- [ ] M-1 attestations does not trigger transition

**Acceptance**: All attestation and state transition tests pass.

---

## T9: Unit Tests - Soulbound Behavior
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T5, T6

### Test Cases
- [ ] locked(tokenId) returns true when ALIVE
- [ ] locked(tokenId) returns false when DECEASED
- [ ] transferFrom reverts with TokenLocked when ALIVE
- [ ] safeTransferFrom reverts with TokenLocked when ALIVE
- [ ] transferFrom succeeds when DECEASED
- [ ] Minting is allowed (not blocked by _beforeTokenTransfer)

**Acceptance**: All soulbound tests pass.

---

## T10: Fuzz Tests - Time-Based Logic
**Status**: `[ ]`  
**Estimate**: 3 hours  
**Dependencies**: T7, T8

### Fuzz Properties
- [ ] Heartbeat with random timestamps maintains missed state correctly
- [ ] Attestation at boundary conditions (exactly interval seconds)
- [ ] Multiple attestations in same block
- [ ] Expiry timestamp validation (past/future)
- [ ] Heartbeat interval edge cases (very small, very large)

**Acceptance**: Fuzz tests run 1000+ iterations without failures.

---

## T11: Invariant Tests - State Machine
**Status**: `[ ]`  
**Estimate**: 4 hours  
**Dependencies**: T8

### Invariants (from P1-P5, P9)
- [ ] P1: While ALIVE, transferFrom always reverts
- [ ] P2: Once DECEASED, state never changes back to ALIVE
- [ ] P3: State remains ALIVE if attestationCount < heirThreshold (even if missed)
- [ ] P4: Cannot transition to DECEASED if heartbeat not missed
- [ ] P5: Non-heir cannot attest (tested via access control)
- [ ] P9: After DECEASED, owner has no control (heartbeat reverts)

### Handler Contract
- [ ] Create ConsentTokenHandler.sol for invariant testing
- [ ] Implement ghost variables to track state history
- [ ] Add actions: mint, heartbeat, attest, warp time, prank caller

**Acceptance**: Invariant tests run 100+ sequences without violations.

---

## T12: Edge Cases and Regression Tests
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T6-T11

### Edge Cases
- [ ] Zero heartbeat interval (should revert or have minimum)
- [ ] Single heir with threshold 1
- [ ] 10 heirs with threshold 10
- [ ] Expiry exactly at block.timestamp
- [ ] Attestation by heir not in original heir list (should revert)
- [ ] DO_NOT_RESURRECT audience at mint time

**Acceptance**: All edge cases handled correctly.

---

## T13: Gas Optimization and Code Review
**Status**: `[ ]`  
**Estimate**: 2 hours  
**Dependencies**: T12

### Optimizations
- [ ] Pack State, Audience, Purpose enums as uint8
- [ ] Use calldata for array parameters
- [ ] Custom errors instead of strings
- [ ] Minimize storage reads in loops
- [ ] Cache storage variables in memory

### Code Review
- [ ] NatSpec documentation complete
- [ ] Function visibility correct (external vs public)
- [ ] No unused variables or imports
- [ ] Consistent naming conventions
- [ ] Solidity 0.8.24 best practices

**Acceptance**: Gas cost under 200k for mint, under 50k for heartbeat/attest. Code review approved.

---

## T14: Coverage Report and Documentation
**Status**: `[ ]`  
**Estimate**: 1 hour  
**Dependencies**: T13

### Deliverables
- [ ] Run `forge coverage` and verify:
  - Line coverage ≥ 95%
  - Branch coverage ≥ 90%
  - Function coverage = 100%
- [ ] Generate coverage report
- [ ] Document any uncovered lines with justification
- [ ] Update README with contract overview

**Acceptance**: Coverage targets met, documentation complete.

---

## Summary

**Total Estimate**: ~36 hours  
**Critical Path**: T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → T9 → T10 → T11 → T12 → T13 → T14

**Milestones**:
1. **Contract Scaffold** (T1-T2): Basic minting works
2. **Core Functionality** (T3-T5): Heartbeat, attestation, soulbound
3. **Testing Complete** (T6-T12): All tests passing, invariants verified
4. **Production Ready** (T13-T14): Optimized, documented, covered

**Risk Areas**:
- Time-based logic (heartbeat, expiry) may have edge cases
- M-of-N attestation threshold logic must be bulletproof
- ERC-5192 transfer override must not break minting/burning
