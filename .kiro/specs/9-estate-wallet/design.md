# Spec 9: Estate wallet — Design

## Sources (read 2026-11-27)

- ERC-6551 reference (github.com/erc6551/reference): `IERC6551Registry`, `IERC6551Account`, `ERC6551AccountLib` (the token is read from the account's bytecode footer at 0x4d, 0x60 bytes) and `ERC6551BytecodeLib` (creation code).
- Canonical registry `0x000000006551c19487814612e58FE06813775758`: 571 bytes of code on Ethereum Sepolia (checked on chain).

## Contracts

**`EstateAccount`** (new, the account implementation; 5.4 KB):
- ERC-6551: `token()`, `state()`, `isValidSigner()` (the living owner only; nobody after death), `receive()`, ERC-165.
- **No `execute`.** After death the token sits with `ESTATE_CUSTODY`, which nobody controls, so a standard account would lock the estate forever (AC7).
- Owner, while ALIVE: `setShares(heirs, bps)` (heirs only, no duplicates, total 10,000) and `setMinimumFee(fee)`.
- Heirs, once DECEASED: `releasable(heir)` and `withdraw()`. Pull payment, checks-effects-interactions, `nonReentrant`. Explicit shares apply while every named heir is still an heir; otherwise the *amount* is split equally. (Splitting 10,000 bps three ways would strand 0.01% of every fee; a test caught this.)

**`SummoningPass`** (changed): constructor `(consentToken, estateRegistry, estateImplementation)`; zero registry = fees disabled, which is the behaviour before spec 9.
- `payPassFee(proposalId)`: escrows ETH for a COMMERCIAL proposal, one payer per proposal. A PRIVATE proposal reverts `PrivatePassIsFree` (AC4).
- `_executeProposal`: for commercial passes, requires escrow ≥ `requiredFee` (the estate's minimum, or 0 if no estate exists yet). It then creates the estate if needed (the registry call is idempotent) and forwards the fee, then mints the pass. Without the fee the final approval reverts `FeeNotPaid(required)`.
- `refundPassFee(proposalId)`: the payer recovers escrow once the proposal has lapsed unexecuted.
- `estateOf(tokenId)`, `requiredFee(tokenId)`, `feePaid(proposalId)`: views.

## Why the fee is escrowed, not paid with the approval

The final approval comes from an heir, but AC3 says heirs never pay. The grantee (a company) pays into escrow, and the heirs' final approval moves it, so heirs never touch money they owe nobody.

## Tests

`contracts/test/EstateWallet.t.sol` (11 passing): binding and signer rules; the full fee path with a 50/30/20 split; the equal split; private-is-free (P3); owner-only-while-alive; share validation; no withdrawal while alive; refunds; reentrancy by a malicious heir contract (P2; the others are unaffected); conservation fuzz over 256 random fee amounts, share splits and withdrawal orders (P1). Test registry: `contracts/test/helpers/ERC6551RegistryForTests.sol`, built from the reference creation code. All 121 contract tests pass.

## App (behind `estateWallet`) — done

- Record page, owner while alive (`EstateOwnerPanel`): "Open my estate" (the canonical registry's `createAccount` with DNR's implementation), a minimum fee for commercial passes, and heirs' shares as percentages (must total 100%).
- Estate page after death (`EstateHeirPanel`): estate balance, amount paid out, your share, "Withdraw my share".
- Pending commercial proposals (`ProposalFee`): the fee the estate requires, what is still due, and "Pay … to the estate".
- Sponsorship allowlist: the registry's `createAccount` only with DNR's implementation and ConsentToken; estate calls only on the token's own estate.
