---
inclusion: always
---

# Project Structure

Monorepo layout:

```
/contracts      - Solidity smart contracts (Foundry)
/web            - Next.js frontend application with VaultGate API routes
/mcp-server     - MCP server for AI integration
/docs           - Documentation and dev log
```

## Contracts

Smart contracts implementing the consent layer and summoning pass system.

## Web

User interface for setting rules, heartbeat management, heir attestation, pass minting/revocation, and the seance chat interface.

**VaultGate API routes** under `web/src/app/api/vault/` (`nonce`, `seal`, `sealed`) store and hand out ciphertext under on-chain checks. Keys are held by Lighthouse Kavach and released only when `SummoningPass.hasValidPass` holds; encryption and decryption happen client-side (`web/src/lib/vault/`).

## MCP Server

Model Context Protocol server exposing tools for AI applications to check consent, verify passes, and fetch memories within approved boundaries.

## Docs

Architecture diagrams, API documentation, and DEVLOG.md tracking development with Kiro features.
