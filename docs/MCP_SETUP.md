# MCP Server Setup

## Overview

The DNR MCP server needs to be registered in Kiro's MCP configuration after the server is built.

## Step 4: Register MCP Server

After building the MCP server (located in `/mcp-server`), register it in `.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "dnr-consent": {
      "command": "node",
      "args": [
        "/Users/kapish/Work/DNR/mcp-server/dist/index.js"
      ],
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

## Environment Variables

Create a `.env` file in the MCP server directory with:

```bash
RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
VAULTGATE_URL=http://localhost:3001
CONSENT_TOKEN_ADDRESS=<deployed-address>
SUMMONING_PASS_ADDRESS=<deployed-address>
```

## Available Tools

Once registered, Kiro will have access to these tools:

- `check_consent(personId, purpose)` - Check consent rules for a person
- `verify_pass(passId)` - Verify a summoning pass is valid
- `fetch_memories(passId, scope?)` - Fetch decrypted memories with a valid pass
- `export_rules_odrl(consentTokenId)` - Export consent rules as ODRL JSON-LD

## Testing MCP Integration

After registration, test the tools:

```bash
# In Kiro, ask:
"Check consent for token ID 1 with purpose private"
"Verify summoning pass 42"
"Fetch memories for pass 42 with scope text"
```

## Build Instructions

Before registration, build the MCP server:

```bash
cd mcp-server
npm install
npm run build
```

The compiled output will be in `mcp-server/dist/index.js`.
