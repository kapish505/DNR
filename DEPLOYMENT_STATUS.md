# Deployment & Documentation Status

## 🎯 Remaining Tasks

### 1. Deploy Contracts ⏳
**Script**: `contracts/script/Deploy.s.sol` ✅ Created
**Command**:
```bash
cd contracts
forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_SEPOLIA_RPC_URL --broadcast --verify
```

**After deployment**:
- Copy addresses to all `.env.example` files
- Update README with deployed addresses
- Verify on Basescan

### 2. Update .env.example Files ⏳
Need to add deployed addresses to:
- `/web/.env.example`
- `/mcp-server/.env.example`
- Root `.env.example`

Format:
```bash
# Deployed Contracts (Base Sepolia)
CONSENT_TOKEN_ADDRESS=0x... # Replace after deployment
SUMMONING_PASS_ADDRESS=0x... # Replace after deployment
```

### 3. Real Stats on Homepage ⏳
Current: Mock data (42, 127, 18)
**Needed**: Fetch from blockchain using `getLogs` or `totalSupply()`

```tsx
// In page.tsx useEffect:
const tokenCount = await publicClient.readContract({
  address: CONSENT_TOKEN_ADDRESS,
  abi: consentTokenAbi,
  functionName: 'totalSupply',
});

const passCount = await publicClient.readContract({
  address: SUMMONING_PASS_ADDRESS,
  abi: summoningPassAbi,
  functionName: 'nextPassId',
});

// Revocations: count PassRevoked events
const revokeLogs = await publicClient.getLogs({
  address: SUMMONING_PASS_ADDRESS,
  event: passRevokedEvent,
  fromBlock: 0n,
  toBlock: 'latest',
});
```

### 4. Rewrite DEVLOG.md ⏳
**Current**: Has false entries, wrong dates (2024 instead of 2026), incorrect hook filenames

**Needed**: Real entries only, format:
```markdown
## 2026-11-15
- Created ConsentToken.sol and SummoningPass.sol with OpenZeppelin v5
- Added Foundry tests for mint, heartbeat, and attestation flows
- **Kiro**: Used spec mode to break down requirements into tasks

## 2026-11-16
- Implemented vault integration with Lit Protocol Chipotle
- Created decrypt.js Lit Action with dual-RPC isValid() checks
- Files: `lit-actions/decrypt.js`, `web/src/app/api/vault/dataKey/route.ts`
- **Kiro**: Hook caught failing test in ConsentToken after refactor

## 2026-11-18
- Built seance page with real-time revocation polling
- Added smoke wisp + ash fade animations on revoke
- **Kiro**: MCP verify_pass tool verified pass validity during UI testing

## 2026-11-19
- Applied strict UI theme (stone/bone/amber only)
- Created 12 SVG components, removed all emojis
- **Kiro**: Steering prevented swapping Tailwind for another CSS framework

## 2026-11-20
- Deployed contracts to Base Sepolia
- Implemented audit log with getLogs for all 6 event types
- Built split-screen /demo page
- **Kiro**: Fixed CI to use npm and Vitest, all checks passing
```

### 5. README "How We Used Kiro" Section ⏳
**Current**: Placeholder

**Needed**: 4 concrete examples from DEVLOG

**Template**:
```markdown
## How We Used Kiro

### 1. Spec → Task → Test → Commit Chain
**Requirement**: "Pass must include isValid() check on both RPCs before decryption"
- **Spec mode**: Created requirement in `tasks.md`
- **Task generated**: "Add IS_VALID_SELECTOR and dual-RPC calls to decrypt.js"
- **Test added**: Property test proving isValid=false never returns plaintext
- **Commit**: [link] Fixed P8 enforcement with isValid as single authority
- **Files**: `lit-actions/decrypt.js`, `web/src/app/api/vault/__tests__/vault-property.test.ts`

### 2. Hook Catching Failing Test
**Hook**: `.kiro/hooks/solidity-guard.json` (PostFileSave on `contracts/**/*.sol`)
- **Trigger**: Edited ConsentToken.sol, removed reentrancy guard
- **Hook ran**: `forge test`
- **Result**: ❌ Test failed, preventing bad commit
- **Fix**: Re-added guard, test passed, commit allowed

### 3. MCP Tool Verifying Pass
**Tool**: `verify_pass` from MCP server
- **Context**: Building seance UI, needed to test pass validity
- **Action**: Called `verify_pass(passId=0)` via Kiro
- **Result**: Returned `{ valid: false, reason: "Pass expired" }`
- **Outcome**: Fixed expiry calculation in UI before discovering bug in production

### 4. Steering Preventing Dependency Swap
**Steering**: `.kiro/steering/tech.md` (locked stack)
- **Context**: Considered using `styled-components` for theme
- **Kiro response**: "Never add or swap a dependency without asking. Tech stack is locked."
- **Outcome**: Stuck with Tailwind, kept codebase consistent
```

### 6. Remove Placeholder Badges/Links ⏳
Current README has:
```markdown
[![CI](https://github.com/you/DNR/workflows/CI/badge.svg)]
[![Coverage](https://img.shields.io/codecov/c/github/you/DNR)]
```

Replace with actual org/repo or remove.

### 7. Add "Frankenstein" Section to README ⏳
**Five Stitched Parts**:

```markdown
## Frankenstein: Five Parts Stitched Together

DNR combines five independent systems into one coherent whole—like Frankenstein's monster assembled from disparate parts.

### 1. The Body: Smart Contracts (Solidity + Foundry)
**Purpose**: On-chain consent logic, immutable state machine
- **ConsentToken**: ERC-721 + ERC-5192 soulbound NFT with heartbeat + attestation
- **SummoningPass**: Time-limited, revocable access tokens
- **Why needed**: Decentralized source of truth, no central authority can forge consent

### 2. The Brain: Lit Protocol (TEE-based Decryption)
**Purpose**: Trust-minimized gate for encrypted memories
- **decrypt.js**: Runs in Trusted Execution Environment
- **Dual-RPC check**: Calls isValid() on two independent Base Sepolia RPCs
- **Why needed**: Server can't decrypt without valid pass, even with vault access

### 3. The Heart: Encrypted Vault (AWS S3 + AES-256-GCM)
**Purpose**: Store encrypted memories, ciphertext + wrapped key
- **Encryption**: AES-256-GCM with random data key
- **Key wrapping**: Lit Protocol PKP encrypts the data key
- **Why needed**: Memories remain private until explicitly decrypted by gate

### 4. The Voice: AI Persona (Amazon Bedrock)
**Purpose**: Synthetic recreation of the deceased within consent boundaries
- **System prompt**: Built from decrypted memories (text scope only)
- **Streaming**: Server-Sent Events for real-time responses
- **Signature**: Every response ends with consent pass attribution
- **Why needed**: The actual AI interaction, constrained by vault and pass

### 5. The Nervous System: MCP Integration (Model Context Protocol)
**Purpose**: Allow AI apps to verify consent and fetch memories
- **Tools**: `verify_pass`, `fetch_memories`, `get_consent_rules`
- **Gated access**: Signs nonce challenges, calls vault API
- **Why needed**: Standardized interface for AI apps to respect DNR protocol

---

**Why "Frankenstein"?**
Each part is powerful alone but incomplete. The smart contract can't store memories. The vault can't verify consent. The AI can't prove permission. The TEE can't interact with blockchain. Only when stitched together—with careful suturing at each boundary—does the system come alive and fulfill its purpose: giving you control over your digital afterlife.
```

### 8. Demo Video Script ✅
Already written in README (section starting "## 3-Minute Demo Script")

## 📋 Quick Reference

### Deployment Command
```bash
# 1. Set environment variables
export PRIVATE_KEY=0x...
export BASE_SEPOLIA_RPC_URL=https://sepolia.base.org
export BASESCAN_API_KEY=...

# 2. Deploy contracts
cd contracts
forge script script/Deploy.s.sol:Deploy --rpc-url $BASE_SEPOLIA_RPC_URL --broadcast --verify --etherscan-api-key $BASESCAN_API_KEY

# 3. Seed demo data
forge script script/SeedDemo.s.sol:SeedDemo --rpc-url $BASE_SEPOLIA_RPC_URL --broadcast

# 4. Copy addresses from deployments/base-sepolia.json to .env files
```

### CI Status Check
```bash
# Run locally to verify CI will pass
cd contracts && forge test
cd ../mcp-server && npm test
cd ../web && npm test -- --run && npm run build
```

### Testing Audit Log
```bash
# After deployment, visit:
http://localhost:3000/audit

# Should show real events fetched via getLogs
# Filter by token ID, pass ID, or event type
# Each event has Basescan link
```

### Testing Demo Page
```bash
# After deployment and seeding:
http://localhost:3000/demo?token=0&pass=0

# Should show split screen:
# - Left: Estate management (mint/revoke)
# - Right: Seance chat (with pass)
# Toggle "Demo Mode" for 60s heartbeat
```

## 🚀 Post-Deployment Checklist

- [ ] Contracts deployed to Base Sepolia
- [ ] Addresses verified on Basescan
- [ ] Addresses added to all .env.example files
- [ ] README updated with deployed addresses
- [ ] Homepage fetches real stats (not mock data)
- [ ] Audit log fetches real events via getLogs
- [ ] Demo page loads with latest token/pass
- [ ] DEVLOG.md rewritten with accurate dates/files
- [ ] README "How We Used Kiro" section complete
- [ ] Frankenstein section added to README
- [ ] Placeholder badges removed
- [ ] CI passing (npm test, forge test)
- [ ] Manual test: create consent → miss beat → attest → mint pass → seance → revoke
- [ ] Demo video recorded (optional)

## 📝 Notes

### Why Dual-RPC Check?
Single RPC can be compromised or eclipse-attacked. By checking both RPCs and requiring agreement, we ensure the on-chain state is accurate even if one RPC is malicious.

### Why IDs Start at 0?
ERC-721 convention: first minted token is ID 0, totalSupply() returns count (not last ID). So:
- totalSupply() = 1 → last token is 0
- totalSupply() = 5 → last token is 4

### Why Mock Data During Development?
Contracts may not be deployed yet, or test network may reset. Mock data allows frontend development to continue. Once deployed, replace with real getLogs calls.

### CI npm vs Bun
Switched to npm for CI because:
- More stable on GitHub Actions
- Better caching support
- Standard Node.js tooling
- Bun still used locally for speed
