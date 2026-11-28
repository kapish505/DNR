# Spec 6: Gasless — Design

Decision (2026-11-27): **Privy native gas sponsorship (EIP-7702)**, not an ERC-4337 smart account. Reason: R4. A 4337 account has a new address and cannot produce `ecrecover` signatures, which the vault gate and Lighthouse Kavach require. EIP-7702 adds code to the existing embedded wallet (an EOA), so the address and its signatures should stay the same. Pimlico was also ruled out because it needs a card on file even for testnets.

## Sources (read 2026-11-27)

- Gas setup: docs.privy.io/wallets/gas-and-asset-management/gas/setup.md. Quote: "Apps must use TEE execution in order to use our native gas sponsorship feature". The App pays tab lists Sepolia among Ethereum testnets.
- Send a transaction: docs.privy.io/wallets/using-wallets/ethereum/send-a-transaction.md:
  `sendTransaction(input, { sponsor?, uiOptions?, address? }) => Promise<{ hash }>`
- Migration guides: docs.privy.io/basics/react/advanced/migrating-to-2.0.md and migrating-to-3.0.md
- TEE migration: docs.privy.io/recipes/tee-wallet-migration-guide.md. It needs `@privy-io/react-auth >= 3.13.0`. Quote: "Existing on-device wallets will be migrated to TEEs when users next log in to your app. This is a one-way change."
- Wallet UIs: docs.privy.io/recipes/react/manage-wallet-UIs.md. `embeddedWallets.showWalletUIs: false` replaces `noPromptOnSignature`.

## Versions

| Package | From | To |
|---|---|---|
| `@privy-io/react-auth` | 1.99.1 | latest 3.x (≥ 3.13.0 for TEE; 3.52.1 at time of writing) |
| `@privy-io/wagmi` | 0.2.x | the release whose peer is `@privy-io/react-auth ^3` (4.0.20 at time of writing) |
| `@privy-io/server-auth` | unchanged | the faucet keeps using it while `gasless` is off |

## Provider config changes (v1 → v3)

```ts
embeddedWallets: {
  ethereum: { createOnLogin: 'users-without-wallets' }, // was embeddedWallets.createOnLogin
  showWalletUIs: false,                                 // was noPromptOnSignature: true
},
defaultChain: sepolia,
supportedChains: [sepolia],
```

Provider order stays `PrivyProvider > QueryClientProvider > WagmiProvider`. `createConfig` and `WagmiProvider` still come from `@privy-io/wagmi`.

## Sending

One hook, `useDnrWrite()` in `web/src/hooks/useDnrWrite.ts`, replaces `useWriteContract` in the six action hooks. Its return shape is the same as today: `{ write, hash, isPending, isConfirming, isSuccess, error }`.

- `gasless` off: wagmi `writeContract`, exactly as today. Fixed gas limits for `attestDeath` and `approvePass` stay.
- `gasless` on:
  1. Check the call against the allowlist (R2): `to` is ConsentToken or SummoningPass, and the function is one of mint, heartbeat, attestDeath, proposePass, approvePass, revokePass. Otherwise refuse before sending.
  2. `encodeFunctionData({ abi, functionName, args })`.
  3. Privy `sendTransaction({ to, data, chainId: 11155111, gasLimit? }, { sponsor: true, uiOptions: { showWalletUIs: false } })` returns `{ hash }`.
  4. Wait for the receipt with the app's public client.

## Gaps against requirements (stated, not hidden)

- **AC2.3 and AC3.3 (server-side enforcement)**: Privy's native sponsorship has no contract allowlist, and client-side sponsorship cannot be gated by our server. In this design the allowlist and caps are checked in client code only. What still limits abuse: Privy's spend limits, prepaid credits and the Sepolia-only chain list, all set in the dashboard. Full compliance needs sponsorship routed through our server (Privy REST `eth_sendTransaction` with `sponsor: true`), which requires session signers on user wallets. That is recorded as follow-up task 6.F.
- **AC4.3 (same address)**: the docs neither confirm nor deny that the address survives TEE migration. Task 6.0 checks it before anything else ships.

## Tasks

- **6.0 (owner, Privy dashboard)**: done 2026-11-27. TEE migration requested; Fee sponsorship on with Ethereum Sepolia; client transactions allowed. On the Free plan no payment method was needed: the dashboard says a card is required "to sponsor gas on mainnets". **Still to check:** sign in with an existing account and confirm its wallet address did not change after the TEE migration.
- 6.1 **Done.** `@privy-io/react-auth` 1.99.1 → 3.52.1, `@privy-io/wagmi` 0.2 → 4.0.20. The provider config is ported (`embeddedWallets.ethereum.createOnLogin`, `showWalletUIs: false`, `defaultChain` and `supportedChains` = Sepolia). The installed types confirm `sendTransaction(input: { to, data, chainId, gasLimit, … }, { sponsor?, uiOptions? }) => Promise<{ hash }>`.
- 6.2 **Done.** `web/src/hooks/useDnrWrite.ts`, used by all six action hooks: flag off → wagmi `writeContract`; flag on → allowlist check, then a sponsored `sendTransaction`. The fixed gas limits (attest 450k, approve 2M) are passed through as `gasLimit`.
- 6.3 **Done**, with a pre-existing bug fixed: nothing in the app called `/api/faucet`, so new flag-off users had 0 ETH. `FaucetDrip` in `providers.tsx` now asks once per session after sign-in when `gasless` is off, and never when it is on.
- 6.4 P2 **done**: `web/src/lib/__tests__/sponsorship.test.ts` covers every action allowed, 500 random contracts refused, and non-actions (transfers, updates) refused. P3 caps: not implemented, see the gap above (needs server-routed sponsorship, 6.F).
- 6.5 P1 (zero balance): manual, because email OTP can't be automated. Run with `NEXT_PUBLIC_FEATURES=gasless`, sign in with a new email, and complete the demo without the faucet. Record the result in docs/DEVLOG.md.
- 6.F (follow-up): server-routed sponsorship for AC2.3 and AC3.3.
