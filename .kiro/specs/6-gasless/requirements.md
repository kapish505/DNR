# Spec 6: Gasless

## Introduction

As a person writing my rules, or an heir acting on them, I want every on-chain step to cost me nothing, so that I can use DNR without ever owning cryptocurrency.

Today a faucet drips testnet ETH into each new embedded wallet. This spec replaces the drip with sponsored gas: the app pays for each allowed transaction through a paymaster. It sits behind the `gasless` feature flag (`web/config/features.ts`). With the flag off, the faucet keeps working exactly as before.

Chain: Ethereum Sepolia (11155111), where the DNR contracts are deployed. Coinbase CDP Paymaster supports only Base and Base Sepolia ("CDP Paymaster currently supports Base Mainnet and Base Sepolia only", docs.cdp.coinbase.com/paymaster/introduction/welcome, read 2026-11-27), so it cannot be used here. The paymaster is chosen in design.md.

## Glossary

- **Sponsored transaction**: a transaction whose gas is paid by the app's paymaster, not by the user.
- **DNR contracts**: ConsentToken and SummoningPass at the addresses in `deployments/sepolia.json`, plus any contract a later Phase 2 spec deploys and adds to the allowlist.
- **Acting address**: the address the contracts see as `msg.sender`, and that is stored as owner, heir or grantee.

## Requirements

### R1: Every DNR action is sponsored

**User Story**: As a new user with an empty wallet, I want to complete every step of the demo, so that cost never blocks me.

**AC1.1**: WHILE `gasless` is on, WHEN a signed-in user mints a consent token, sends a heartbeat, attests a death, proposes a pass, approves a pass or revokes a pass, THE SYSTEM SHALL submit it as a sponsored transaction.

**AC1.2**: WHILE `gasless` is on, THE SYSTEM SHALL NOT require the user's acting address to hold any ETH for the actions in AC1.1.

**AC1.3**: WHILE `gasless` is on, THE SYSTEM SHALL NOT call the faucet.

**AC1.4**: WHILE `gasless` is off, THE SYSTEM SHALL behave as before this spec (faucet drip, user-paid gas).

### R2: Only DNR contracts are sponsored

**User Story**: As the operator, I want sponsorship limited to DNR, so that nobody can drain the paymaster with unrelated transactions.

**AC2.1**: WHEN a transaction targets an address that is not a DNR contract, THE SYSTEM SHALL refuse to sponsor it.

**AC2.2**: WHEN a transaction targets a DNR contract with a function selector that is not one of the actions in AC1.1, THE SYSTEM SHALL refuse to sponsor it.

**AC2.3**: The allowlist SHALL be enforced by a party the user's browser cannot bypass (the paymaster's policy or this app's server), not only by client code.

### R3: Abuse limits

**AC3.1**: THE SYSTEM SHALL cap sponsored transactions per acting address per day (default 30) and per app per day (default 2,000).

**AC3.2**: WHEN a cap is reached, THE SYSTEM SHALL refuse sponsorship and show a message that says when the limit resets.

**AC3.3**: Counters SHALL live in the shared store (Upstash), so all server instances enforce one limit.

### R4: Identity and signatures do not change

**User Story**: As an heir, I want the address on my record to keep working everywhere, so that gasless mode does not lock me out of the vault.

**AC4.1**: THE acting address used for transactions SHALL be the same address that signs vault challenges, Kavach auth messages and séance challenges.

**AC4.2**: Signatures from the acting address SHALL verify with plain `ecrecover` (EIP-191 personal_sign), as the vault gate and Lighthouse Kavach require today.

**AC4.3**: WHEN `gasless` is turned on for an existing user, THE SYSTEM SHALL keep their acting address unchanged, so records naming them as owner, heir or grantee still apply.

### R5: Failure is visible and safe

**AC5.1**: WHEN sponsorship fails or is refused, THE SYSTEM SHALL show a friendly message (spec: `web/src/lib/errors.ts`) and SHALL NOT retry with the user's own funds without asking.

**AC5.2**: WHEN the paymaster is not configured, THE SYSTEM SHALL fall back to the flag-off behaviour and log it once on the server.

## Correctness properties

**P1 (zero balance)**: For every new user whose acting address holds 0 ETH, the full demo (rules → heartbeat missed → heirs attest → pass proposed and approved → séance → revoke) completes with `gasless` on. Tested by the core-flow e2e with wallets that are never funded.

**P2 (allowlist)**: For any transaction whose `to` is not a DNR contract, or whose selector is not in AC1.1, sponsorship is refused. Property-tested over random targets and selectors.

**P3 (caps)**: For any sequence of sponsorship requests, the number granted per address per day never exceeds the cap, including under concurrent requests.

**P4 (same identity)**: For every user, the address recovered from a vault challenge signature equals the address that sent their sponsored transactions.

## Out of scope

- Mainnet sponsorship and billing.
- Sponsoring transactions to any non-DNR contract.

## Open decision (for design.md)

R4 rules out the usual ERC-4337 smart account: it has a new contract address, and it cannot produce `ecrecover` signatures, which Kavach and the vault gate rely on. Two candidates meet R1–R4:

1. **Privy native gas sponsorship (EIP-7702).** The embedded wallet keeps its address and gets smart-account code. Sepolia is listed. Requires TEE-mode wallets, and the docs do not say whether testnet sponsorship needs billing set up.
2. **ERC-4337 smart account with Pimlico**, with the EOA kept as the vault identity. This breaks AC4.1 unless every vault and Kavach check is rewritten for ERC-1271, and Pimlico requires a card on file even for testnets.
