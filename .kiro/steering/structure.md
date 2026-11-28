---
inclusion: always
---

# Project Structure

Monorepo layout:

```
/contracts      - Solidity smart contracts (Foundry)
/web            - Next.js frontend application with VaultGate API routes
/mcp-server     - MCP server for AI integration
/circuits       - Noir circuits for private rules (spec 11): private_rules (live) and private_rules_spike (the gate). bb.js 5.3.0 generates the Solidity verifier, matching browser proofs
/docs           - Documentation and dev log
```

## Contracts

Smart contracts implementing the consent layer and summoning pass system.

## Web

User interface for setting rules, heartbeat management, heir attestation, pass minting/revocation, and the seance chat interface.

**VaultGate API routes** under `web/src/app/api/vault/` (`nonce`, `seal`, `sealed`) store and hand out ciphertext under on-chain checks. Keys are held by Lighthouse Kavach and released only when `SummoningPass.hasValidPass` holds; encryption and decryption happen client-side (`web/src/lib/vault/`).

**Feature flags** for Phase 2 add-ons live in `web/config/features.ts` (`NEXT_PUBLIC_FEATURES=all|none|a,b`). Every add-on checks `isOn(...)`; the core demo must pass with all flags on and all off (`bun run test:e2e:flags`).

**Core-flow e2e** `web/tests/core-flow.spec.ts` drives the whole demo on the deployed Sepolia contracts with throwaway wallets (`E2E_*` keys in web/.env).

## Circuits

Noir (nargo) circuits and their tests. `bb write_solidity_verifier` output is copied into `contracts/src/verifiers/` and deployed as its own contract.

## MCP Server

Model Context Protocol server exposing tools for AI applications to check consent, verify passes, and fetch memories within approved boundaries.

## Docs

Architecture diagrams, API documentation, and DEVLOG.md tracking development with Kiro features.
