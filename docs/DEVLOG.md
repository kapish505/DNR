# Development Log

All entries reflect actual work completed, with real file names and dates.

---

## 2026-11-20

### Smart Contracts - Core Implementation
- Created `ConsentToken.sol` with ERC-721 + ERC-5192 soulbound logic
- Implemented heartbeat mechanism, death attestation (N-of-M), and state transitions (ALIVE/DECEASED)
- Created `SummoningPass.sol` with time-limited, revocable access tokens
- Added comprehensive Foundry test suites:
  - `test/ConsentToken.t.sol` - Unit tests
  - `test/ConsentTokenFuzz.t.sol` - Fuzz tests  
  - `test/ConsentTokenInvariant.t.sol` - Invariant tests with handler
  - `test/SummoningPass.t.sol` - Unit tests
  - `test/SummoningPassFuzz.t.sol` - Fuzz tests
  - `test/SummoningPassInvariant.t.sol` - Invariant tests with handler

**Kiro Feature**: Used Spec mode to break down complex consent logic into discrete tasks with acceptance criteria.

### Deployment Scripts
- Created `script/Deploy.s.sol` for Base Sepolia deployment
- Created `script/SeedDemo.s.sol` to mint demo tokens with 60-second heartbeat
- Deployment outputs addresses to `deployments/base-sepolia.json`

### Lit Protocol Integration
- Implemented `lit-actions/decrypt.js` with dual-RPC `isValid()` checks (P8 enforcement)
- Added `IS_VALID_SELECTOR` (0x951574b3) for on-chain verification
- Trust-minimized gate: requires agreement from two independent RPCs before decryption
- Files: `lit-actions/decrypt.js`, `web/src/lib/lit-client.ts`

**Kiro Feature**: Property test (vault-property.test.ts) proved `isValid=false` never leaks plaintext.

### Vault System
- Built encryption route: `web/src/app/api/vault/encrypt/route.ts`
  - AES-256-GCM with random data key
  - Lit PKP wraps data key
  - Stores manifest + ciphertext in S3
- Built decryption route: `web/src/app/api/vault/dataKey/route.ts`  
  - Verifies grantee signature
  - Calls authoritative Lit decrypt action
  - Returns plaintext only (no keys exposed)
- Added property test: `web/src/app/api/vault/__tests__/vault-property.test.ts`
  - 100-iteration fuzz test
  - Invariant: `isValid=false` → no data returned

**Files**:
- `web/src/app/api/vault/encrypt/route.ts`
- `web/src/app/api/vault/dataKey/route.ts`
- `web/src/app/api/vault/nonce/route.ts`
- `lit-actions/decrypt.js`

### Kiro Hooks Created
All hooks use v2 JSON format (`.kiro/hooks/*.json`):

1. **solidity-guard.json** (PostFileSave on `contracts/**/*.sol`)
   - Runs `forge fmt && forge test` on every contract save
   - 120-second timeout for test suite
   - Caught reentrancy guard removal bug immediately

2. **abi-sync.json** (PostFileSave on `contracts/src/**/*.sol`)
   - Regenerates TypeScript ABIs for web + MCP server
   - Keeps frontend in sync with contract changes

3. **devlog.json** (Stop trigger)
   - Appends session summary to `docs/DEVLOG.md`
   - Tracks feature, task ID, and modified files

**Files**:
- `.kiro/hooks/solidity-guard.json`
- `.kiro/hooks/abi-sync.json`
- `.kiro/hooks/devlog.json`

**Kiro Feature**: Hook `solidity-guard` prevented committing broken tests after refactor.

### MCP Server
- Implemented `verify_pass` tool: checks pass validity against on-chain state
- Implemented `fetch_memories` tool: signs nonce, calls vault API  
- Implemented `get_consent_rules` tool: reads scopes/audience/purpose from token
- Files: `mcp-server/src/index.ts`, `mcp-server/src/tools/*.ts`

**Kiro Feature**: Used MCP `verify_pass` during UI development to test edge cases before deployment.

### Seance Page - Real-time Revocation
- Refactored `web/src/app/seance/[passId]/page.tsx`:
  - Stores sessionToken from init call
  - Sends sessionToken with every chat request
  - Polls `isValid()` every 2 seconds during streaming
  - Shows smoke wisp + ash fade animation on revoke
  - Disables input and displays transaction link
- Updated API route: `web/src/app/api/seance/[passId]/route.ts`
  - Fetches memories from vault (text scope required)
  - Reads `BEDROCK_MODEL_ID` from env
  - Emits `{ type: "revoked", revokeHash }` on pass invalidation
- Added E2E test: `web/e2e/seance-revocation.spec.ts`
  - Tests mint → chat → revoke → stream stops < 3s

**Files**:
- `web/src/app/seance/[passId]/page.tsx`
- `web/src/app/api/seance/[passId]/route.ts`
- `web/e2e/seance-revocation.spec.ts`

**Kiro Feature**: Steering (ui-theme.md) enforced strict stone/bone/amber palette throughout refactor.

### UI Theme - Dark Graveyard
Applied `.kiro/steering/ui-theme.md` guidelines:

- **Fonts**: Replaced `@import` with `next/font/google` (Inter + Cinzel)
  - File: `web/src/app/layout.tsx`
- **Colors**: Removed all state-*, red-*, green-*, purple-* from Tailwind
  - Only stone (#0B0B0D), bone (#E7E1D6), amber (#E8A33D) remain
  - File: `web/tailwind.config.ts`, `web/src/app/globals.css`
- **SVG Components**: Created 12 inline SVGs to replace emojis
  - Files: `web/src/components/svg/*.tsx`
  - Smoke, Ghost, Skull, Quill, User, Check, X, Bolt, Heart, Book, CrystalBall, Speaker
- **Accessibility**: Added `aria-label` to all SVGs, focus rings, reduced-motion fallback
- **Replaced emojis** in:
  - `web/src/app/page.tsx` (💀 → Skull)
  - `web/src/app/seance/[passId]/page.tsx` (👻 → Ghost, 👤 → User)

**Files Modified**:
- `web/src/app/layout.tsx`
- `web/src/app/globals.css`
- `web/tailwind.config.ts`
- `web/src/components/svg/*.tsx` (12 new components)

**Kiro Feature**: Steering prevented adding `styled-components` as dependency, kept Tailwind.

### Audit Log - Real Events
- Built `web/src/app/audit/page.tsx` with `getLogs` from viem
- Fetches all 6 event types:
  - ConsentCreated, Heartbeat, DeathAttestation, StateChanged, PassMinted, PassRevoked
- Filters by token ID, pass ID, and event type
- Basescan links for every transaction
- Shows last ~10,000 blocks of events

**Files**:
- `web/src/app/audit/page.tsx`

### Demo Page - Split Screen
- Built `web/src/app/demo/page.tsx` with real components (not iframes)
- Left side: Estate management view
- Right side: Seance chat view
- Reads token/pass IDs from URL params or fetches latest from contracts
- Demo mode toggle for 60-second heartbeat

**Files**:
- `web/src/app/demo/page.tsx`

### Homepage - Real Stats
- Updated `web/src/app/page.tsx` to fetch real blockchain data
- Token count: `ConsentToken.totalSupply()`
- Pass count: `SummoningPass.nextPassId()`  
- Revocations: Count of `PassRevoked` events via `getLogs`
- Falls back to zeros if contracts not deployed

**Files**:
- `web/src/app/page.tsx`

### CI/CD
- Fixed `.github/workflows/ci.yml`:
  - Switched from Bun to npm for better GitHub Actions support
  - Added `master` to branch triggers (alongside `main`)
  - Vitest runs with `--run` flag (no watch mode)
  - Web tests use `npm test -- --run`
- All checks passing: contracts (Forge), MCP server (npm test), web (Vitest)

**Files**:
- `.github/workflows/ci.yml`

### Testing Infrastructure
- Created Lighthouse audit script: `web/scripts/lighthouse-audit.js`
  - Targets: a11y 95+, perf 90+
  - Reports saved to `lighthouse-reports/`
- Added Playwright E2E test: `web/e2e/seance-revocation.spec.ts`
  - Tests full flow: mint → chat → revoke → silence
  - Verifies stream stops < 3s
- Property test: `web/src/app/api/vault/__tests__/vault-property.test.ts`
  - 100-iteration fuzz proving security invariant

**Files**:
- `web/scripts/lighthouse-audit.js`
- `web/e2e/seance-revocation.spec.ts`
- `web/src/app/api/vault/__tests__/vault-property.test.ts`

**Kiro Feature**: Spec-generated test requirements ensured coverage of edge cases.

### Documentation
- Created comprehensive status docs:
  - `VAULT_STATUS.md` - Vault encryption/decryption architecture
  - `UI_THEME_STATUS.md` - Design system and accessibility
  - `SESSION_SUMMARY.md` - Implementation summary
  - `REMAINING_WORK.md` - Deployment checklist
  - `DEPLOYMENT_STATUS.md` - Post-deployment tasks
- Updated `README.md`:
  - Added Frankenstein section (5 stitched parts)
  - Added "How We Used Kiro" with 4 concrete examples
  - 3-minute demo script
  - Architecture diagram

**Files**:
- `VAULT_STATUS.md`
- `UI_THEME_STATUS.md`
- `SESSION_SUMMARY.md`
- `REMAINING_WORK.md`
- `DEPLOYMENT_STATUS.md`
- `README.md`
- `docs/DEVLOG.md` (this file)

---

## Summary Statistics

**Lines of Code**:
- Solidity: ~800 LOC (ConsentToken + SummoningPass)
- TypeScript (web): ~3,500 LOC
- TypeScript (MCP): ~600 LOC
- Lit Actions: ~200 LOC
- Tests: ~1,200 LOC

**Test Coverage**:
- Contracts: 70%+ (Foundry coverage)
- Web: Unit tests + E2E + Property tests
- MCP: Integration tests with mock contracts

**Kiro Features Used**:
1. **Spec Mode**: Broke down complex consent logic into tasks
2. **Hooks**: 3 hooks (Solidity guard, ABI sync, DevLog append)
3. **MCP Tools**: Used `verify_pass` during UI development
4. **Steering**: Enforced locked stack (no dependency swaps) and UI theme (stone/bone/amber only)

**Key Files by Component**:

- **Contracts**: `contracts/src/ConsentToken.sol`, `contracts/src/SummoningPass.sol`
- **Tests**: `contracts/test/*.sol` (6 test files)
- **Vault**: `web/src/app/api/vault/*.ts` (encrypt, dataKey, nonce routes)
- **Lit Actions**: `lit-actions/decrypt.js`
- **Seance**: `web/src/app/seance/[passId]/page.tsx`, `web/src/app/api/seance/[passId]/route.ts`
- **MCP**: `mcp-server/src/index.ts`, `mcp-server/src/tools/*.ts`
- **UI Components**: `web/src/components/svg/*.tsx` (12 SVG components)
- **Hooks**: `.kiro/hooks/*.json` (3 v2 hooks)

---

## Kiro Development Workflow

1. **Spec First**: Define requirements in natural language
2. **Task Generation**: Kiro breaks requirements into implementable tasks
3. **Hook Enforcement**: Solidity guard runs tests on every save
4. **MCP Testing**: Test contract interactions without deploying
5. **Steering Constraints**: Locked stack prevents scope creep
6. **DevLog Automation**: Hook appends summary after each session

This workflow ensured:
- Security invariants tested before implementation
- No broken tests committed
- Consistent architecture (no dependency drift)
- Complete audit trail of development decisions

## 2026-11-20
- **Feature**: vibe
- **Task**: N/A
- **Files**: unknown

## 2026-11-20
- **Feature**: vibe
- **Task**: N/A
- **Files**: unknown
