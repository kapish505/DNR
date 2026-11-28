# Spec 7: Heir quorum for passes — Design

No contract changes. The existing design already meets every requirement:

| Requirement | Where |
|---|---|
| AC1.1 quorum = heirThreshold | `ConsentToken.mint` / `updateHeirs` set it; `SummoningPass.approvePass` reads it via `getHeartbeatConfig` |
| AC1.2 proposer counts | `proposePass` sets `approvals[msg.sender] = true; approvalCount = 1` |
| AC1.3, AC1.4 | `approvePass` executes only when `approvalCount >= heirThreshold`; `executed` blocks repeats (`ProposalAlreadyExecuted`) |
| AC1.5 | `isHeir` checks in `proposePass`, `approvePass` |
| AC2.1–AC2.3 | `revokePass`: any heir, one transaction, sets `revoked`; `isValid` / `hasValidPass` check it |
| AC3.1 | `approvals[msg.sender]` mapping, `AlreadyApproved` |

## One decision worth recording

The same threshold N gates two things: confirming a death and granting a pass. A separate pass quorum would let an owner say "any 2 of my 4 heirs may confirm my death, but all 4 must agree to summon me". That is a contract change (new field, migration of existing tokens). It is not needed by this spec, and is listed as a possible follow-up.

## Tasks

- 7.1 Property tests P1–P3: `contracts/test/fuzz/HeirQuorumFuzz.t.sol`. Done, passing.
- 7.2 UI copy on the estate page states the quorum ("2 of 3 heirs must agree; any one of you can revoke"). Check that the existing copy says this.
