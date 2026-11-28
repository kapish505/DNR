# Spec 8: Death proof

## Introduction

As a person writing my rules, I want my death to need more than my heirs' word, and I want a missed check-in to be reversible, so that nobody can declare me dead by mistake or by collusion while I am alive.

Today, a missed heartbeat plus M-of-N heir attestations makes a token DECEASED at once. This spec replaces that with three steps: a **claim**, an **independent attestation** from a registrar, and a **challenge window** in which the owner can cancel the claim with one heartbeat.

**Flag and compatibility.** A contract cannot read a front-end flag, so death proof is a **per-token option chosen by the owner at mint** (`deathProof = true`). With the `deathProof` flag off, the app mints tokens without it and the core demo is unchanged. With the flag on, the app mints with it. Tokens without the option behave exactly as before.

**Chain.** Ethereum Sepolia. EAS `0xC2679fBD37d54388Ce493F1DB75320D236e1815e` and SchemaRegistry `0x0a7E2Ff54e76B8E6659aedc9103FB21c038050D0`, confirmed on chain on 2026-11-27: both have code, and `EAS.getSchemaRegistry()` returns the registry.

## Glossary

- **Claim**: an open assertion that the owner may be dead, started after a missed heartbeat.
- **Registrar**: an address the owner names while alive to stand in for a death registry or notary. In the demo it is a test wallet with the "registrar" role.
- **Death attestation**: an EAS attestation under DNR's death schema, made by a registrar, naming the consent token.
- **Challenge window**: 7 days in production, 2 minutes in demo mode. Set per token at mint.

## Requirements

### R1: Options at mint

**AC1.1**: WHEN the owner mints with `deathProof = true`, THE SYSTEM SHALL store the registrar addresses (1 to 3) and the challenge window (120 seconds to 30 days).

**AC1.2**: WHILE ALIVE, the owner SHALL be able to change registrars and the window. After a claim is open, they SHALL be able to do so only by cancelling the claim first.

### R2: A missed heartbeat opens a claim

**AC2.1**: WHEN the heartbeat is missed and the first heir attests, THE SYSTEM SHALL open a claim and record when it opened.

**AC2.2**: WHILE a claim is open, further heirs MAY attest. Each attestation is recorded against the claim.

**AC2.3**: Opening a claim SHALL NOT change the state from ALIVE.

### R3: Three conditions for DECEASED

**AC3.1**: THE SYSTEM SHALL set DECEASED for a death-proof token only when all three hold:
(a) at least N distinct heirs have attested on the open claim;
(b) an EAS attestation exists that uses the DNR death schema, names this token, is made by one of the token's registrars, is not revoked and has not expired, and was made after the claim opened;
(c) the challenge window, counted from the later of (a) and (b), has passed with no owner heartbeat.

**AC3.2**: Finalising SHALL be a separate call (`finalizeDeath`) that anyone may make once AC3.1 holds.

**AC3.3**: WHEN AC3.1 does not hold, `finalizeDeath` SHALL revert with the specific condition that is missing.

### R4: The owner can always come back

**AC4.1**: WHEN the owner sends a heartbeat while a claim is open, THE SYSTEM SHALL cancel the claim and keep the state ALIVE.

**AC4.2**: WHEN a claim is cancelled, THE SYSTEM SHALL emit an event naming every heir who attested on it, so the audit log flags them.

**AC4.3**: A cancelled claim's attestations SHALL NOT count towards any later claim.

### R5: Audit

**AC5.1**: The Book of the Dead SHALL show claims opened, registrar attestations, cancellations (with the heirs who attested flagged) and finalisations.

## Correctness properties

**P1 (all three or nothing)**: For any sequence of heir attestations, registrar attestations, time warps and heartbeats, a death-proof token reaches DECEASED only if AC3.1 (a), (b) and (c) all held when `finalizeDeath` was called.
**P2 (owner wins the window)**: For any open claim, an owner heartbeat before finalisation always returns the token to ALIVE with no open claim.
**P3 (no stale proof)**: An EAS attestation made before the claim opened, by a non-registrar, for another token, revoked, or expired never satisfies AC3.1(b).
**P4 (legacy unchanged)**: Tokens minted without death proof behave exactly as before this spec (the existing test suite passes unchanged).

## Out of scope

- A real death registry integration. The registrar role stands in for one.
- Off-chain identity checks of the registrar.
