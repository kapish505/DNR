# Spec 7: Heir quorum for passes

## Introduction

As a person writing my rules, I want my heirs to agree together before anyone may summon me, and I want any one of them to be able to stop it, so that granting is hard and stopping is easy.

**Status:** this behaviour already exists in `SummoningPass` (built in spec 2: `proposePass`, `approvePass`, `revokePass`). This spec states it as requirements and pins it with property tests. It has **no feature flag**: it is core consent behaviour, and turning it off would weaken the core demo rather than add to it.

## Requirements

### R1: Quorum to grant

**AC1.1**: The quorum N SHALL be the token's `heirThreshold` and M its number of heirs, both set by the owner while ALIVE (`mint`, `updateHeirs`), with 1 ≤ N ≤ M ≤ 10.

**AC1.2**: WHEN an heir proposes a pass, THE SYSTEM SHALL count the proposal as that heir's approval.

**AC1.3**: WHEN fewer than N distinct heirs have approved a proposal, THE SYSTEM SHALL NOT mint a pass.

**AC1.4**: WHEN the N-th distinct heir approves, THE SYSTEM SHALL mint exactly one pass, and SHALL refuse further approvals of that proposal.

**AC1.5**: WHEN a non-heir proposes or approves, THE SYSTEM SHALL revert with `UnauthorizedHeir`.

### R2: Any one heir can stop it

**AC2.1**: WHEN any single heir revokes a valid pass, THE SYSTEM SHALL mark it revoked in that transaction, with no further approvals needed.

**AC2.2**: WHEN a pass is revoked, `isValid` and `hasValidPass` SHALL return false for it immediately, so the vault rule closes in the same block.

**AC2.3**: The revoking heir need not be one who approved the pass.

### R3: No double counting

**AC3.1**: WHEN an heir who already approved a proposal (including its proposer) approves it again, THE SYSTEM SHALL revert with `AlreadyApproved` and leave the count unchanged.

## Correctness properties

**P1**: For all M in [2, 10], N in [2, M] and k in [1, N−1], a proposal with k distinct approvals mints no pass.
**P2**: For all M, N and any heir h, h's revoke of a valid pass succeeds and leaves `isValid` and `hasValidPass` false.
**P3**: For any heir, a second approval of the same proposal reverts and the approval count is unchanged.

Tests: `contracts/test/fuzz/HeirQuorumFuzz.t.sol` (256 random cases per property), plus unit tests in `SummoningPass.t.sol`.
