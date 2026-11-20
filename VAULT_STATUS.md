# Vault System Status

## ✅ Completed

### 1. Kiro Hooks (v2 JSON format)
- **solidity-guard.json**: PostFileSave on `contracts/**/*.sol` → `forge fmt && forge test`
- **abi-sync.json**: PostFileSave on `contracts/src/**/*.sol` → regenerate ABIs for web + mcp-server
- **devlog.json**: Stop trigger → append date/feature/taskId/files to `docs/DEVLOG.md`

### 2. Lit Protocol Integration (Chipotle-compliant)
**Verified against developer.litprotocol.com:**
- ✅ REST API endpoint: `https://api.chipotle.litprotocol.com/core/v1/lit_action`
- ✅ PKP-based Encrypt/Decrypt (no ACCs)
- ✅ Action identity via CID
- ✅ Groups bind PKPs to permitted action CIDs
- ✅ MANIFEST derivation pattern
- ❌ No Datil/Naga patterns used

### 3. Vault Routes

#### `/api/vault/encrypt` (POST)
- Verifies caller is consent token owner + ALIVE state
- Generates random AES-256-GCM data key
- Encrypts file with AES (IV + authTag + ciphertext)
- Calls Lit PKP Encrypt to wrap data key
- **Ready**: S3 PutObject stubbed (awaiting AWS credentials)

#### `/api/vault/dataKey` (POST)
- Validates challenge format and freshness
- Recovers signer from signature
- **Early rejection**: if recovered signer ≠ on-chain grantee → 403 (before Lit call)
- Fetches pass details from Base Sepolia RPC
- Loads `decrypt.js` from filesystem
- Calls Lit action with passId/scope/signature/challenge
- Lit action calls `isValid()` on BOTH RPCs first (P8 enforcement)
- AES-256-GCM decrypts file data with returned key
- Returns plaintext ONLY (no keys exposed)
- **Ready**: S3 GetObject stubbed (awaiting AWS credentials)

### 4. Lit Action: `decrypt.js`
- Added `IS_VALID_SELECTOR` (0x951574b3)
- **Calls `isValid(passId)` on BOTH RPCs FIRST**
- If `isValid=false` → immediate rejection, no further checks
- Dual-RPC consensus on isValid result
- Fetches `getPassDetails` for grantee/scopes verification
- Verifies recovered signer = on-chain grantee
- Verifies requested scope in pass scopes
- Challenge freshness check (60s window, not future)
- ALL checks pass → calls `Lit.Actions.Decrypt(pkpId, ciphertext)`

### 5. Property Test
**File**: `web/src/app/api/vault/__tests__/vault-property.test.ts`

**Invariant tested**: `isValid(passId) = false` → no plaintext or dataKey returned

**Coverage**:
- 100-iteration fuzz loop with random invalid states
- Boundary tests (exactly at expiry)
- Multi-reason failures (expired + revoked)
- All invalid states: not found, revoked, expired, consent ALIVE

### 6. Cleanup
- ✅ Deleted `/vaultgate/` Express service (replaced by Next.js API routes)
- ✅ Deleted old `.kiro.hook` files (replaced with v2 JSON)

## 🚧 Pending (Not Blockers)

### AWS S3 Integration
**Current state**: Upload/download stubbed with mock responses

**To implement** (when AWS credentials available):
```typescript
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3'

// In encrypt route:
const s3 = new S3Client({ region: process.env.AWS_REGION })
await s3.send(new PutObjectCommand({
  Bucket: process.env.AWS_S3_BUCKET,
  Key: `consent-${tokenId}/scope-${scope}/data.enc`,
  Body: combined, // IV + authTag + ciphertext
}))

// In dataKey route:
const obj = await s3.send(new GetObjectCommand({
  Bucket: process.env.AWS_S3_BUCKET,
  Key: `consent-${tokenId}/scope-${scope}/data.enc`,
}))
const encryptedData = await obj.Body.transformToString('base64')
```

**Env vars needed**:
- `AWS_REGION`
- `AWS_S3_BUCKET`
- `AWS_ACCESS_KEY_ID` (or use IAM role)
- `AWS_SECRET_ACCESS_KEY`

### Development Mocks
Add to `.env.example` and `.env`:
```bash
# For testing vault without S3
DEV_MOCK_WRAPPED_KEY=<base64-wrapped-key>
DEV_MOCK_ENCRYPTED_DATA=<base64-iv-tag-ciphertext>
```

### PKP Group Binding
The decrypt action CID must be added to the PKP's permitted actions group:
1. Deploy `decrypt.js` with final MANIFEST
2. Compute CID: `await cidForCode(decryptActionSource)`
3. Use Lit SDK or API to add CID to PKP's group
4. Document this in deployment guide

## 🧪 Testing Status

**Cannot run yet** (tools not in PATH):
- ❌ `forge test` (Solidity tests P7, P8, P9)
- ❌ `tsc --noEmit` (TypeScript compilation check)
- ❌ `vitest run` (property test execution)
- ❌ `bun install @aws-sdk/client-s3` (AWS SDK installation)

**When available**, run:
```bash
# Contracts
cd contracts && forge test -vvv

# TypeScript
cd web && bun run tsc --noEmit

# Property test
cd web && bun test src/app/api/vault/__tests__/vault-property.test.ts

# Install AWS SDK
cd web && bun add @aws-sdk/client-s3
```

## 🔐 Security Properties Enforced

1. **P8 (isValid authority)**: Lit action calls `isValid()` FIRST on both RPCs
2. **Early grantee check**: API rejects if recovered signer ≠ on-chain grantee (before expensive Lit call)
3. **Dual-RPC consensus**: Both Base Sepolia RPCs must agree on isValid + passDetails
4. **Challenge binding**: Challenge must contain passId + scope + nonce + timestamp
5. **Challenge freshness**: 60s window, not from future
6. **Scope verification**: Requested scope must be in pass's on-chain scopes
7. **No key leakage**: API only returns plaintext, never the AES data key or wrapped key
8. **Owner-only upload**: Only consent token owner while ALIVE can encrypt/upload
9. **Action immutability**: Changing decrypt.js changes CID → new vault (code is policy)

## 📊 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     DNR Vault System                        │
└─────────────────────────────────────────────────────────────┘

1. ENCRYPT (Owner while ALIVE)
   ┌──────────┐    ┌─────────────┐    ┌──────────┐
   │  Owner   │───→│ /api/vault/ │───→│ Lit PKP  │
   │ uploads  │    │  encrypt    │    │ Encrypt  │
   └──────────┘    └─────────────┘    └──────────┘
                          │                  │
                          ↓                  ↓
                    ┌──────────┐      ┌──────────┐
                    │ AES-256  │      │ Wrapped  │
                    │   Data   │      │   Key    │
                    └──────────┘      └──────────┘
                          │                  │
                          └─────────┬────────┘
                                    ↓
                              ┌──────────┐
                              │ AWS S3   │
                              │  Store   │
                              └──────────┘

2. DECRYPT (Grantee with valid pass)
   ┌──────────┐    ┌─────────────┐    ┌──────────┐
   │ Grantee  │───→│ /api/vault/ │───→│  Check   │
   │  signs   │    │   dataKey   │    │ grantee  │
   └──────────┘    └─────────────┘    └──────────┘
        │                  │                  │
        │                  ↓                  ↓
        │            ┌──────────┐       ┌──────────┐
        │            │   Lit    │       │  Base    │
        │            │ decrypt  │←──────│ Sepolia  │
        │            │ action   │       │   RPC    │
        │            └──────────┘       └──────────┘
        │                  │
        │                  │ calls isValid() FIRST
        │                  │ on BOTH RPCs
        │                  ↓
        │            ┌──────────┐
        │            │ isValid? │
        │            └──────────┘
        │                  │
        │             true │  false
        │                  ↓       ↓
        │            ┌──────────┐  ❌
        │            │ Decrypt  │
        │            │ data key │
        │            └──────────┘
        │                  │
        │                  ↓
        │            ┌──────────┐
        │            │ AES-GCM  │
        │            │ decrypt  │
        │            └──────────┘
        │                  │
        └──────────────────┼───→ ✅ plaintext
```

## 🎯 Next Steps

1. **When forge available**: Run contract tests to verify P7, P8, P9 fixes
2. **When vitest available**: Run property test to verify isValid=false invariant
3. **AWS credentials**: Add to `.env`, install `@aws-sdk/client-s3`, implement S3 upload/download
4. **PKP setup**: Bind decrypt.js CID to PKP's permitted actions group
5. **Integration test**: End-to-end flow (mint pass → encrypt → decrypt → revoke → verify rejection)
6. **MCP server**: Wire up vault routes to MCP tools for AI memory access

## 📝 Files Modified

### Created
- `.kiro/hooks/solidity-guard.json`
- `.kiro/hooks/abi-sync.json`
- `.kiro/hooks/devlog.json`
- `web/src/app/api/vault/__tests__/vault-property.test.ts`
- `VAULT_STATUS.md` (this file)

### Modified
- `lit-actions/decrypt.js` (added isValid() calls on both RPCs)
- `web/src/app/api/vault/encrypt/route.ts` (Lit PKP encryption, S3 structure)
- `web/src/app/api/vault/dataKey/route.ts` (grantee check, Lit decrypt call, AES-GCM)

### Deleted
- `vaultgate/` (entire directory)
- `.kiro/hooks/*.kiro.hook` (3 old-format hook files)
