# Spec 9: Estate wallet

## Introduction

As a person writing my rules, I want any commercial use of my likeness after death to pay my estate, and I want to decide while alive how my heirs share it, so that a company profiting from a recreation of me pays the people I chose.

Behind the `estateWallet` flag. Each consent token gets an **ERC-6551 token-bound account**, "the estate". Fees for commercial passes are paid to it. Heirs withdraw their shares through a pull-payment splitter written in-house (OpenZeppelin v5 removed `PaymentSplitter`).

**Libraries:** ERC-6551 canonical registry and reference account implementation. Read from the erc6551 reference repository before coding; record the addresses and version in design.md.

## Requirements

**AC1** (estate account): THE estate of token T SHALL be the ERC-6551 account for (chain 11155111, ConsentToken, T, salt 0), computable by anyone from the registry, and created on first use.

**AC2** (shares): WHILE ALIVE, the owner SHALL set each heir's share in basis points, totalling 10,000. Shares SHALL be fixed at DECEASED.

**AC3** (fees): WHEN a pass with purpose COMMERCIAL is minted, THE SYSTEM SHALL require a fee of at least the owner's minimum, set while alive, paid in ETH to the estate in the same transaction as the final approval. The fee is paid by the proposer or grantee, never by the approving heirs.

**AC4** (private is free): A pass with purpose PRIVATE SHALL never require or accept a fee.

**AC5** (pull, not push): Heirs SHALL withdraw their own share; THE SYSTEM SHALL never send funds to heirs automatically.

**AC6** (safety): Withdrawals SHALL follow checks-effects-interactions and be reentrancy-safe. One heir's failed withdrawal SHALL NOT block the others.

**AC7** (who controls the estate): After death the token is held by `ESTATE_CUSTODY`, an address nobody holds a key for. So a standard ERC-6551 account's `execute`, which only the token holder may call, would lock the estate forever. THE estate account SHALL therefore be DNR's own ERC-6551-compatible implementation: the pull-payment splitter lives *in the account*, funds leave it only through heirs' `withdraw` under the share rules, and it has no general `execute` once the token is DECEASED. While ALIVE it accepts fees but pays out nothing, because commercial passes need DECEASED anyway.

## Correctness properties

**P1 (conservation)**: For any sequence of fees and withdrawals, total withdrawn ≤ total received, and each heir's withdrawn ≤ share × received.
**P2 (isolation)**: No heir can withdraw another heir's share, by calling directly or through reentrancy.
**P3 (private is free)**: For every private-purpose pass, the estate's balance is unchanged and any attached value is refused.
