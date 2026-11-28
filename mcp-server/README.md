# do-not-resurrect-mcp

Before your AI imitates a real person, ask whether they agreed to it.

People are already building chatbots from the messages of the dead. [Do Not Resurrect](https://github.com/kapish505/DNR) lets someone write down, while alive, whether AI may imitate them, and lets their family switch it off later. This MCP server is the check any AI app can run first. It reads the answer straight from the public contracts on Ethereum Sepolia, so there is no account and no API key.

## Add it to your assistant

Kiro (`.kiro/settings/mcp.json`) and any other MCP client:

```json
{
  "mcpServers": {
    "dnr": {
      "command": "npx",
      "args": ["-y", "do-not-resurrect-mcp"]
    }
  }
}
```

That's all. It talks to the live DNR deployment by default.

## Tools

| Tool | Ask it | It answers |
|---|---|---|
| `check_consent` | "May I recreate person #4 for a private chat?" | `allowed`, or why not: still alive (or a death claim still pending: `death_claim_pending`), opted out (`do_not_resurrect`), purpose, audience or scope beyond what they agreed to, consent expired, or rules kept private (`private_rules`: only a pass the heirs proved fits counts, so use `verify_pass`) |
| `verify_pass` | "Is summoning pass #12 still valid?" | valid, or revoked, expired or not found |
| `export_rules_odrl` | "What exactly did person #4 agree to?" | their rules as ODRL JSON-LD, the W3C rights language |
| `fetch_memories` | "Give me the memories pass #12 unlocks" | decrypted memories, only for the wallet the pass was issued to, only while the pass is valid |
| `verify_pq_consent` | "Is person #4's consent signature quantum-safe?" | `verified` when an ML-DSA-65 signature by the record's owner is anchored on EAS and still matches the rules on chain (needs `VAULTGATE_URL` to fetch the signed document) |

Try it in your assistant: *"Use dnr to check whether consent token 0 allows private use."*

## Settings (all optional)

| Variable | Default | Needed for |
|---|---|---|
| `RPC_URL` | public Sepolia RPC | a faster or private RPC |
| `CONSENT_TOKEN_ADDRESS` | `0xD168…1E57` | your own deployment |
| `SUMMONING_PASS_ADDRESS` | `0xEcCc…082C` | your own deployment |
| `VAULTGATE_URL` | none | `fetch_memories` |
| `GRANTEE_PRIVATE_KEY` | none | `fetch_memories`: the wallet a pass was issued to |
| `LOGS_RPC_URL` | Tenderly public Sepolia gateway | `verify_pq_consent`: an RPC that serves old event logs |

`fetch_memories` signs a single-use challenge with the grantee key, downloads the ciphertext, and recovers the key from Lighthouse Kavach, which releases it only if `hasValidPass` is true on-chain for that wallet. The DNR server never sees the key or the plaintext. Use a testnet-only key.

## From source

```bash
git clone https://github.com/kapish505/DNR && cd DNR/mcp-server
bun install && bun run build
node dist/index.js
```

MIT licensed.
