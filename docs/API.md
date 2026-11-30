# DNR API Documentation

## Smart Contract ABIs

### ConsentToken.sol

ERC-721 + ERC-5192 soulbound token representing afterlife consent rules.

#### Functions

##### `mint`

```solidity
function mint(
    string[] memory scopes,
    Audience audience,
    Purpose purpose,
    uint256 expiry,
    address[] memory heirs,
    uint256 heirThreshold,
    uint256 heartbeatInterval
) external returns (uint256 tokenId)
```

**Description**: Mint a new consent token with rules and heir configuration.

**Parameters**:
- `scopes`: Array of allowed scopes (e.g., ["voice", "text", "likeness"])
- `audience`: FAMILY_ONLY (0) or ANYONE (1)
- `purpose`: PRIVATE (0) or COMMERCIAL (1)
- `expiry`: Unix timestamp after which no new passes can be minted
- `heirs`: Array of heir addresses
- `heirThreshold`: M-of-N threshold for death attestation
- `heartbeatInterval`: Seconds between required heartbeats (60 for demo)

**Returns**: Token ID of newly minted consent token

**Events**: `Transfer(address(0), msg.sender, tokenId)`, `Locked(tokenId)`

---

##### `heartbeat`

```solidity
function heartbeat(uint256 tokenId) external
```

**Description**: Update heartbeat timestamp to prove liveness.

**Parameters**:
- `tokenId`: Consent token ID

**Requirements**:
- Caller must be token owner
- Token state must be ALIVE

**Events**: `Heartbeat(tokenId, block.timestamp)`

---

##### `attestDeath`

```solidity
function attestDeath(uint256 tokenId) external
```

**Description**: Heir attests that token owner is deceased. When M-of-N threshold is reached and heartbeat is missed, token transitions to DECEASED.

**Parameters**:
- `tokenId`: Consent token ID

**Requirements**:
- Caller must be a designated heir
- Heartbeat must be missed (`block.timestamp - lastHeartbeat > heartbeatInterval`)
- Token state must be ALIVE

**Events**: `DeathAttestation(tokenId, msg.sender, attestationCount)`

**State Change**: If threshold reached: `StateChanged(tokenId, DECEASED)`, `Unlocked(tokenId)`

---

##### `getConsentRules`

```solidity
function getConsentRules(uint256 tokenId) external view returns (
    string[] memory scopes,
    Audience audience,
    Purpose purpose,
    uint256 expiry,
    State state
)
```

**Description**: Read consent rules and current state.

**Parameters**:
- `tokenId`: Consent token ID

**Returns**: All consent rules and token state

---

##### `locked` (ERC-5192)

```solidity
function locked(uint256 tokenId) external view returns (bool)
```

**Description**: Check if token is locked (non-transferable).

**Parameters**:
- `tokenId`: Consent token ID

**Returns**: `true` if ALIVE, `false` if DECEASED

---

### SummoningPass.sol

ERC-721 representing time-limited, revocable access to a deceased person's data.

#### Functions

##### `mintPass`

```solidity
function mintPass(
    uint256 consentTokenId,
    address grantee,
    uint256 expiry,
    string[] memory scopes,
    Audience audience,
    Purpose purpose
) external returns (uint256 passId)
```

**Description**: Mint a summoning pass within consent rules.

**Parameters**:
- `consentTokenId`: Associated consent token ID
- `grantee`: Address that will receive access
- `expiry`: Unix timestamp when pass expires
- `scopes`: Requested scopes (must be ⊆ consent scopes)
- `audience`: Requested audience (must be ≤ consent audience)
- `purpose`: Requested purpose (must be ≤ consent purpose)

**Requirements**:
- Consent token must be DECEASED
- Caller must be a designated heir
- `expiry <= consentToken.expiry`
- Requested parameters must be within consent rules

**Returns**: Pass ID of newly minted summoning pass

**Events**: `PassMinted(passId, consentTokenId, grantee, expiry, scopes)`

---

##### `revokePass`

```solidity
function revokePass(uint256 passId) external
```

**Description**: Revoke a summoning pass, immediately terminating access.

**Parameters**:
- `passId`: Summoning pass ID

**Requirements**:
- Pass must exist
- Caller must be a designated heir of the associated consent token

**Events**: `PassRevoked(passId, msg.sender, block.timestamp)`

---

##### `isValid`

```solidity
function isValid(uint256 passId) external view returns (bool)
```

**Description**: **Single source of truth** for pass validity. Returns true if and only if:
1. Pass exists
2. Not revoked
3. Not expired (`block.timestamp <= expiry`)
4. Associated consent token is DECEASED

**Parameters**:
- `passId`: Summoning pass ID

**Returns**: `true` if valid, `false` otherwise

---

##### `getPassDetails`

```solidity
function getPassDetails(uint256 passId) external view returns (
    uint256 consentTokenId,
    address grantee,
    uint256 expiry,
    string[] memory scopes,
    bool revoked
)
```

**Description**: Read pass details.

**Parameters**:
- `passId`: Summoning pass ID

**Returns**: All pass metadata

---

## VaultGate API

Next.js API routes under `web/src/app/api/vault/`. The gate stores and hands out **ciphertext only**; keys are held by Lighthouse Kavach and released only when `SummoningPass.hasValidPass(reader, token, keccak256(scope))` is true on-chain. Encryption and decryption happen on the client (`web/src/lib/vault/client.ts`). Design and trust model: [VAULT_DESIGN.md](VAULT_DESIGN.md).

**Base URL**: your deployment (e.g. `https://dnr-ten.vercel.app`) or `http://localhost:3000`.

### `GET /api/vault/health`

`200 {"status":"ok","service":"vaultgate",...}`

### `POST /api/vault/nonce`

Issue a single-use nonce (2 minutes, stored in Upstash Redis in production).

```json
{ "passId": "0", "scope": "text" }
```

Response:

```json
{ "nonce": "<64 hex>", "issuedAt": 1795290000, "challenge": "dnr|0|text|<nonce>|1795290000", "expiresIn": 120 }
```

### `POST /api/vault/seal`

Store memories the owner encrypted in the browser. Use `sealMemories()` rather than calling this directly.

```json
{
  "tokenId": "0",
  "scope": "text",
  "vaultId": "Qm…",
  "iv": "<base64, 12 bytes>",
  "ciphertext": "<base64>",
  "filename": "memories.txt",
  "challenge": "dnr-seal|0|text|Qm…|<sha256(ciphertext)>|1795290000",
  "signature": "0x… (EIP-191, token owner)"
}
```

Accepted only if the challenge matches this exact upload and is under 5 minutes old, the signer owns the token, the token is ALIVE, the scope is consented, and Kavach's stored rule for `vaultId` is exactly the `hasValidPass` rule with a zero owner.

| Status | `error` |
|---|---|
| 400 | `invalid_challenge`, `invalid_payload`, `vault_condition_mismatch`, `validation_error` |
| 403 | `unauthorized`, `token_not_alive`, `scope_not_consented` |
| 404 | `token_not_found` |
| 503 | `vault_not_configured` (Supabase settings missing) |

### `POST /api/vault/sealed`

Return the ciphertext to the grantee of a valid pass. Use `openVault()`, which then recovers the key from Kavach and decrypts locally.

```json
{ "passId": "0", "scope": "text", "nonce": "<64 hex>", "challenge": "dnr|0|text|<nonce>|<issuedAt>", "signature": "0x… (EIP-191, grantee)" }
```

Response:

```json
{ "consentTokenId": "0", "scope": "text", "vaultId": "Qm…", "iv": "<base64>", "sha256": "<hex>", "ciphertext": "<base64>" }
```

| Status | `error` |
|---|---|
| 400 | `invalid_challenge`, `challenge_mismatch`, `validation_error` |
| 401 | `invalid_nonce` (unknown, used or expired) |
| 403 | `unauthorized_grantee`, `pass_invalid`, `scope_not_in_pass` |
| 404 | `not_found` (nothing sealed for that scope) |
| 503 | `store_not_configured`, `vault_not_configured` |

Even with the ciphertext, nothing can be read without the key, which Kavach releases only after its own on-chain `hasValidPass` check for the signer.

---

## MCP Server Tools

### Tool: `check_consent`

Check if a person's consent rules allow AI recreation.

**Input Schema**:

```json
{
  "personId": "7",
  "purpose": "private"
}
```

**Parameters**:
- `personId`: Consent token ID (string)
- `purpose`: "private" or "commercial"

**Output (DECEASED)**:

```json
{
  "consentAvailable": true,
  "state": "DECEASED",
  "rules": {
    "scopes": ["text", "likeness"],
    "audience": "FAMILY_ONLY",
    "purpose": "PRIVATE",
    "expiry": 1735689600
  }
}
```

**Output (ALIVE)**:

```json
{
  "consentAvailable": false,
  "message": "Consent rules are not accessible for living individuals."
}
```

---

### Tool: `verify_pass`

Verify a summoning pass is valid and retrieve its details.

**Input Schema**:

```json
{
  "passId": "42"
}
```

**Parameters**:
- `passId`: Summoning pass token ID (string)

**Output (valid)**:

```json
{
  "valid": true,
  "passId": "42",
  "grantee": "0x1234...",
  "expiry": 1735689600,
  "scopes": ["text"],
  "consentTokenId": "7"
}
```

**Output (invalid)**:

```json
{
  "valid": false,
  "reason": "Pass has been revoked"
}
```

---

### Tool: `fetch_memories`

Read a vault as the pass grantee. Needs `VAULTGATE_URL` and `GRANTEE_PRIVATE_KEY` (the pass grantee's key) in `mcp-server/.env`.

**Input**: `{ "passId": "0", "scope": "text" }` (both required)

**Flow**: checks `isValid` and the pass scope, signs the gate's challenge to get the ciphertext, signs Kavach's auth message to recover the key (Kavach checks `hasValidPass` on-chain), then decrypts locally.

**Output (success)**:

```json
{ "success": true, "passId": "0", "scope": "text", "consentTokenId": "0", "vaultId": "Qm…", "data": "<plaintext memories>" }
```

**Errors** (`success: false`): `summoning_pass_invalid`, `scope_not_allowed`, `grantee_mismatch`, `pass_invalid`, `invalid_nonce`, `not_found`, `kavach_denied`, `integrity`.

### Tool: `export_rules_odrl`

Export consent rules as ODRL JSON-LD policy document.

**Input Schema**:

```json
{
  "consentTokenId": "7"
}
```

**Parameters**:
- `consentTokenId`: Consent token ID (string)

**Output**:

```json
{
  "@context": "http://www.w3.org/ns/odrl.jsonld",
  "@type": "Offer",
  "uid": "urn:dnr:consent:7",
  "permission": [
    {
      "target": "urn:dnr:person:7",
      "action": ["reproduce", "present"],
      "constraint": [
        {
          "leftOperand": "purpose",
          "operator": "eq",
          "rightOperand": "private"
        },
        {
          "leftOperand": "dateTime",
          "operator": "lt",
          "rightOperand": "2025-01-01T00:00:00Z"
        }
      ],
      "assignee": "urn:dnr:family:7"
    }
  ]
}
```

---

## Web UI Routes

### Public Routes

- `/` - Landing page
- `/audit` - Public audit log of all summonings

### Authenticated Routes

- `/consent/create` - Create a new consent token
- `/consent/:tokenId` - View consent token and manage heartbeat
- `/consent/:tokenId/attest` - Heir attestation page
- `/estate/:tokenId` - Estate management (mint/revoke passes)
- `/seance/:passId` - Seance chat interface (grantee only)

### API Routes (Next.js)

- `POST /api/auth/faucet` - Drip testnet ETH to new wallet
- `GET /api/events` - Query on-chain events for audit log

---

## Error Codes

### Smart Contract Errors

- `TokenLocked()` - Attempted transfer of locked (ALIVE) token
- `UnauthorizedHeir()` - Caller is not a designated heir
- `HeartbeatNotMissed()` - Cannot attest death, heartbeat is current
- `AlreadyAttestedByThisHeir()` - Heir has already attested for this token
- `TokenNotDeceased()` - Action requires token to be DECEASED
- `ConsentRulesViolated()` - Pass parameters exceed consent rules
- `PassExpired()` - Pass has expired
- `PassRevoked()` - Pass has been revoked
- `PassNonTransferable()` - Attempted transfer of summoning pass

### VaultGate Errors

- `InvalidSignature` - Signature verification failed
- `PassInvalid` - On-chain `isValid()` returned false
- `RateLimitExceeded` - Too many requests
- `kavach_denied` - Kavach refused to release the key (no valid pass for this scope)

### MCP Server Errors

- `OnChainReadFailed` - RPC call to Ethereum Sepolia failed
- `VaultGateError` - VaultGate API returned an error
- `ScopeNotAllowed` - Requested scope not permitted by pass

---

## Rate Limits

### VaultGate API

- **Per IP**: 100 requests / minute
- **Per Grantee**: 1000 requests / hour
- **Per Pass**: 10 data key requests / minute (to prevent abuse)

### Ethereum Sepolia RPC

- Public RPC: ~50 requests / second (shared)
- Recommended: Use Alchemy, Infura, or QuickNode for production

---

## Signature Format (EIP-191)

VaultGate uses EIP-191 personal_sign for challenge verification.

**Message to Sign**:

```
DNR VaultGate Challenge
Pass ID: {passId}
Challenge: {timestamp}
```

**Example (viem)**:

```typescript
import { privateKeyToAccount } from 'viem/accounts';

const account = privateKeyToAccount('0x...');
const message = `DNR VaultGate Challenge\nPass ID: 42\nChallenge: 1735689600`;
const signature = await account.signMessage({ message });
```

---

## Webhook Events (Future)

Not implemented in v0.1.0, but planned for future:

- `consent.created` - New consent token minted
- `consent.deceased` - Token transitioned to DECEASED
- `pass.minted` - New summoning pass created
- `pass.revoked` - Pass was revoked
- `heartbeat.missed` - Owner failed to send heartbeat

Heirs and grantees could subscribe to these events for notifications.
