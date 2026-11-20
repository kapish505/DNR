# DNR MCP Server

Model Context Protocol server for Do Not Resurrect consent verification.

## Features

- **check_consent**: Check if a person's consent rules allow AI recreation
- **verify_pass**: Verify a summoning pass is valid
- **fetch_memories**: Fetch decrypted memories with a valid pass (VaultGate integration)
- **export_rules_odrl**: Export consent rules as ODRL JSON-LD

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with deployed contract addresses
```

## Build

```bash
npm run build
```

## Development

```bash
npm run dev
```

## Register in Kiro

Add to `.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "dnr-consent": {
      "command": "node",
      "args": ["/Users/kapish/Work/DNR/mcp-server/dist/index.js"],
      "env": {
        "RPC_URL": "${RPC_URL}",
        "VAULTGATE_URL": "${VAULTGATE_URL}",
        "CONSENT_TOKEN_ADDRESS": "${CONSENT_TOKEN_ADDRESS}",
        "SUMMONING_PASS_ADDRESS": "${SUMMONING_PASS_ADDRESS}"
      }
    }
  }
}
```

## Usage in Kiro

After registration, you can use the tools in Kiro:

```
Check consent for token ID 1 with purpose private
```

```
Verify summoning pass 42
```

```
Fetch memories for pass 42 with scope text
```

```
Export ODRL rules for consent token 1
```
