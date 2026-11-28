# Spec 11: Private rules

## Introduction

As a person writing my rules, I do not want the world to read exactly what I allowed, so the chain should hold only a commitment to my rules. Anyone asking for a pass must still prove, in zero knowledge, that the request fits them. My heirs and I can see the rules, because we hold the salt.

Behind the `privateRules` flag. Highest-risk spec, so its first task was a spike.

## Spike result (gate passed, 2026-11-27)

- Circuit `circuits/private_rules_spike`: hidden (audience, purpose, salt); public commitment = Poseidon(audience, purpose, salt) and the requested purpose. It proves "a request with this purpose is allowed by the committed rules" (not Do Not Resurrect; commercial only with commercial consent). 7 Noir tests pass: valid proofs succeed; wrong salt, looser claimed rules, over-reaching purpose and Do Not Resurrect fail.
- Toolchain: nargo 1.0.0, bb 6.0.0 (installed by noirup and bbup), `poseidon` library **v0.4.0** (v0.1.1 from its README does not compile on nargo 1.0.0). bb 6 uses `-t evm` (`--verifier_target`); the older docs' `--oracle_hash keccak` flag is gone.
- Verifier: `bb write_solidity_verifier -t evm` gives a ZK UltraHonk `HonkVerifier` (18.1 KB runtime, under the 24 KB limit), with linked libraries, so it is deployed by a forge script, not `forge create`. It needs solc ≥ 0.8.27: the project moved to 0.8.28 (within the locked ^0.8.24), and all 110 contract tests still pass.
- On chain: deployed to Ethereum Sepolia at `0x72134A9b298FD0127a928Dd3e96e119C6b2D6899`. `verify(proof, [commitment, 0])` returns true. The same proof with the request changed to commercial reverts. Verify costs about 2.6M gas locally.
- Foundry tests: `contracts/test/PrivateRulesSpikeTest.t.sol` (6 passing: valid proof, request and commitment binding, tamper rejection, gas).

## Full build (done 2026-11-27)

- Circuit `circuits/private_rules`: hidden scopes bitmask (text 1, voice 2, likeness 4), audience, purpose, salt; public commitment = Poseidon(scopes, audience, purpose, salt) and the request (scopes bitmask, audience, purpose). 9 Noir tests, including every allowed rule/request combination.
- Proving and the verifier come from the same library: `@aztec/bb.js` 5.3.0 with `@noir-lang/noir_js` 1.0.0 (bb.js 6 is not on npm; the bb 6 CLI's verifier would not match browser proofs). `UltraHonkBackend.getSolidityVerifier` generated `contracts/src/verifiers/PrivateRulesVerifier.sol`. The spike verifier, its test and script were removed.
- Contracts: `ConsentToken.mintPrivate(commitment, expiry, heirs, threshold, interval, registrars, window)`, `updatePrivateRules`, `rulesCommitment`, `canReadRules(token, who)` (owner or heir; the Kavach rule). `updateRules` makes rules public again. `SummoningPass.proposePassWithProof(..., proof)` checks the proof against `[commitment, scopeMask, audience, purpose]`; `proposePass` refuses private tokens (`ProofRequired`).
- Salt: `keccak256(sig(SALT_MESSAGE) ‖ expiry) mod p`. The owner can always re-derive it and recover the rules from the commitment (only 48 rule sets exist). Heirs get rules + salt from a Kavach vault under `canReadRules`; the ciphertext is stored by `/api/private-rules` only for the owner of a live private token.
- Proofs are made in the browser (`lib/privateRulesProver.ts`); rules and salt never leave the device.
- Deployed 2026-11-27: ConsentToken `0x1e69794e742D031a1536c7d037bd303aA28DD510` (block 12222026), SummoningPass `0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae`, PrivateRulesVerifier `0x0A6fdeD21a9C9a3Afb7Ac43cB393ae4c28fD5Bb6`, all source-verified. EstateAccount implementation reused.
- Gas (AC5): `proposePassWithProof` at threshold 1 (verifies and mints) ~3.46M in Foundry, **~5.81M measured on Sepolia**; the app uses a fixed 8M limit.
- Tests: Foundry `PrivateRules.t.sol` (18, with a real bb.js proof), web unit `privateRules.test.ts` (P1 exhaustively: 48 rule sets × 28 requests through the circuit), live e2e `tests/private-rules.spec.ts`.
- Known limits: a minted pass is public, so it reveals a lower bound on the rules. One owner's tokens with identical rules and expiry share a commitment. Expiry stays public (passes need it).

## Requirements

**AC1** (commitment only): WHILE `privateRules` is on, THE SYSTEM SHALL store `commitment = Poseidon(rules…, salt)` in the consent token instead of plaintext scopes, audience and purpose. The chain SHALL never store the rules in plaintext.

**AC2** (who can read): THE owner and heirs SHALL be able to see the rules in the UI. The rules and salt are encrypted to them through the vault (Kavach rule: owner or heir of the token).

**AC3** (prove to mint): WHEN an heir proposes a pass, THE SYSTEM SHALL require a proof that the pass's scopes, audience and purpose satisfy the committed rules. `SummoningPass` SHALL verify it on chain before the proposal is stored.

**AC4** (binding): A proof SHALL be bound to its commitment and to the exact request (scopes bitmask, audience, purpose, expiry bound), so it cannot be replayed for a different request or token.

**AC5** (gas): The verify call SHALL get a fixed gas limit measured on Sepolia (see the spec 8 gas note).

## Correctness properties

**P1**: A pass request outside the committed rules never yields a valid proof (Noir tests over every rule combination).
**P2**: The chain never stores the rules in plaintext: no storage slot or event of a private-rules token contains the scopes, audience or purpose.
**P3**: A valid proof for request R and commitment C fails verification for any R' ≠ R or C' ≠ C (Foundry, as in the spike).
