# Spec 8: Death proof — Design

## Contract (ConsentToken, redeployed)

The constructor now takes `(IEAS eas, bytes32 deathSchema)`, both immutable. The old `mint` ABI is unchanged, so the app, the MCP server and existing tests keep working, and tokens minted with it behave exactly as before (P4).

| Function | Who | What |
|---|---|---|
| `mintWithDeathProof(…7 mint args…, address[] registrars, uint64 challengeWindow)` | anyone | `mint` plus 1–3 registrars and a window of 120 s – 30 days |
| `attestDeath(tokenId)` | heir | unchanged checks. For a death-proof token it opens a claim on the first attestation, records the attester, sets `quorumAt` when N is reached, and **never** sets DECEASED |
| `submitDeathProof(tokenId, uid)` | anyone | attaches a registrar's EAS attestation to the open claim |
| `finalizeDeath(tokenId)` | anyone | DECEASED only when quorum, a valid proof and `max(quorumAt, proofAt) + window` have all passed. Re-checks the attestation, so a proof revoked after submission blocks it |
| `heartbeat(tokenId)` | owner | as before, and cancels an open claim, emitting `ClaimCancelled(tokenId, epoch, attesters)` |
| `updateHeirs` | owner | as before, and cancels an open claim (the owner acting proves they are alive) |
| `updateDeathProof(tokenId, registrars, window)` | owner, ALIVE, no open claim | change or remove; bumps the epoch so attestations never carry across modes |
| `getDeathProof(tokenId)` | view | config and claim state |

Claims reuse the existing attestation epoch. A heartbeat already bumps the epoch, which wipes attestations, so a cancelled claim's attestations cannot count later (AC4.3) with no extra storage.

### What counts as a valid proof (`_checkDeathProof`)

`EAS.getAttestation(uid)` must return:
- uid matches and is non-zero;
- `schema == deathSchema`;
- not revoked; not expired;
- `time >= claimOpenedAt`;
- `data == abi.encode(address(this), tokenId)` (exactly 64 bytes);
- `attester` is one of the token's registrars.

### Schema

`"address consentToken,uint256 tokenId"`, no resolver, revocable. Its UID is `keccak256(abi.encodePacked(schema, address(0), true))`. `Deploy.s.sol` registers it with the SchemaRegistry if it is missing.

### Addresses (Ethereum Sepolia, confirmed on chain 2026-11-27)

- EAS `0xC2679fBD37d54388Ce493F1DB75320D236e1815e`
- SchemaRegistry `0x0a7E2Ff54e76B8E6659aedc9103FB21c038050D0`

## App (behind `deathProof`)

- Create page: with the flag on, a "Death proof" section asks for a registrar address and a window (demo: 2 minutes), and `mintWithDeathProof` is used.
- Record and estate pages show the claim: opened, quorum, proof, a countdown to the end of the window, then "Finalize".
- `/registrar` page: a registrar signs in and attests a death for a token number. It calls `EAS.attest` with the DNR schema, then `submitDeathProof`.
- Book of the Dead: `ClaimOpened`, `DeathProofSubmitted`, `ClaimCancelled` (attesting heirs flagged) and `StateChanged`.
- MCP `check_consent` reports an open claim as `death_claim_pending`.

## Gas: measure on Sepolia, not locally

The core-flow e2e showed that Sepolia charges far more than Foundry's local EVM for storage-heavy calls:

| Call | `forge test --gas-report` max | Sepolia gas used |
|---|---|---|
| `attestDeath` (final) | ~142k | ~307k |
| `approvePass` (final, mints) | ~490k | ~1.34–1.44M |

A gas estimate from a lagging node also prices the cheap path of a threshold-crossing call. So the app sets fixed limits from the Sepolia figures (`attestDeath` 450k, `approvePass` 2M). `finalizeDeath` will get the same treatment once it is measured on Sepolia.

## Tasks

- 8.1 Contract and tests (`contracts/test/DeathProof.t.sol`: 11 unit tests and 2 fuzz properties). **Done, passing; all 91 earlier tests still pass.**
- 8.2 **Done 2026-11-27.** Redeployed and source-verified on Etherscan: ConsentToken `0xE0F52AFeE2A275c5aB74381C11ae14322047BB05` (block 12220796), SummoningPass `0xCD1d442F0832937E517Aa8f72Fe0a3b3f49A21e4`, EstateAccount implementation `0x68Cf6166bA0dF606ED99f7d74B77dDd264743A8d`; death schema registered, UID `0x348ad19b2a29d413940566fbba6698b8b7235aec471b4ca8723fa54f9bef96ae`. Env files, ABIs (web and MCP), MCP defaults, CI and README updated. The core-flow e2e passes on the new contracts.
- Gas measured on Sepolia: the first `attestDeath` on a death-proof token ~494k (it opens the claim), so the app limit is 800k for every attestation.
- 8.3 **Done.** Create page: "Proof of death" section (registrar, 2-minute or 7-day window) → `mintWithDeathProof`. Record and estate pages: `DeathClaim` panel (three steps, countdown, "Finalise the death"); it is shown for any death-proof token even with the flag off, because it is real on-chain state. `/registrar` page: EAS `attest` with the DNR schema, then `submitDeathProof`. The sponsorship allowlist admits EAS `attest` only under the DNR schema.
- 8.4 **Done.** `web/tests/death-proof.spec.ts`, live on Sepolia with real EAS: heirs alone cannot; a registrar proof inside the window cannot; after the window anyone can finalise. Passes with the flag on; skipped with it off.

## Known quirk (found by the e2e, 2026-11-27)

`isHeartbeatMissed(tokenId)` returns **true for a token that does not exist** (its `lastHeartbeat` is 0). A lagging RPC node that has not yet seen a just-minted token therefore reports it "missed" at once. Attestation itself is safe: the chain where the transaction runs has the real heartbeat, so an early attempt reverts. Clients must not treat "missed" as meaningful until the token exists (`ownerOf` succeeds) and the interval has elapsed. Contract fix for a later deploy: return false when the token does not exist.
