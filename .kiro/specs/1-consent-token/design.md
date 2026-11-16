# Consent Token Design

## Architecture Overview

The ConsentToken contract is an ERC-721 NFT with ERC-5192 (soulbound) behavior. It manages:
1. **Consent rules**: On-chain storage of scopes, audience, purpose, expiry
2. **Heartbeat mechanism**: Timestamp tracking and liveness checks
3. **Heir attestation**: M-of-N multisig for death confirmation
4. **State transitions**: ALIVE → DECEASED (irreversible)

## Data Structures

### Enums

```solidity
enum State {
    ALIVE,    // 0: Token owner is alive, token is locked
    DECEASED  // 1: Owner declared dead by heirs, token is unlocked
}

enum Audience {
    FAMILY_ONLY,        // 0: Only family members may access
    ANYONE,             // 1: Public access allowed
    DO_NOT_RESURRECT    // 2: No AI recreation permitted
}

enum Purpose {
    PRIVATE,     // 0: Non-commercial use only
    COMMERCIAL   // 1: Commercial use allowed
}
```

### Structs

```solidity
struct ConsentRules {
    string[] scopes;      // ["text", "voice", "likeness"]
    Audience audience;    // Who may summon
    Purpose purpose;      // Usage restrictions
    uint256 expiry;       // Unix timestamp; no passes after this
    State state;          // Current lifecycle state
}

struct HeartbeatConfig {
    uint256 lastHeartbeat;      // Last successful heartbeat timestamp
    uint256 interval;           // Required heartbeat frequency (seconds)
    address[] heirs;            // Designated heir addresses
    uint256 heirThreshold;      // M in M-of-N
    uint256 attestationCount;   // Current death attestations
}
```

### Storage Mappings

```solidity
mapping(uint256 => ConsentRules) public consentRules;
mapping(uint256 => HeartbeatConfig) public heartbeatConfig;
mapping(uint256 => mapping(address => bool)) public hasAttestedDeath;
```

## Contract Interface

### External Functions

```solidity
/// @notice Mint a new consent token with rules and heirs
/// @param scopes Array of allowed data scopes
/// @param audience Who may access data
/// @param purpose Usage restrictions
/// @param expiry Consent expiration timestamp
/// @param heirs Array of heir addresses
/// @param heirThreshold M-of-N threshold
/// @param heartbeatInterval Seconds between required heartbeats
function mintConsentToken(
    string[] calldata scopes,
    Audience audience,
    Purpose purpose,
    uint256 expiry,
    address[] calldata heirs,
    uint256 heirThreshold,
    uint256 heartbeatInterval
) external returns (uint256 tokenId);

/// @notice Send heartbeat to prove liveness
/// @param tokenId Token to heartbeat
function heartbeat(uint256 tokenId) external;

/// @notice Attest owner's death (heir only)
/// @param tokenId Token to attest
function attestDeath(uint256 tokenId) external;

/// @notice Get consent rules for a token
/// @param tokenId Token to query
function getConsentRules(uint256 tokenId) external view 
    returns (ConsentRules memory);

/// @notice Get heartbeat config for a token
/// @param tokenId Token to query
function getHeartbeatConfig(uint256 tokenId) external view 
    returns (HeartbeatConfig memory);

/// @notice Check if heartbeat is missed
/// @param tokenId Token to check
function isHeartbeatMissed(uint256 tokenId) external view returns (bool);
```

### ERC-5192 Implementation

```solidity
/// @notice Check if token is locked (non-transferable)
/// @param tokenId Token to check
/// @return true if ALIVE, false if DECEASED
function locked(uint256 tokenId) external view returns (bool);

/// @notice Override ERC-721 transfers to enforce locking
function _beforeTokenTransfer(
    address from,
    address to,
    uint256 tokenId,
    uint256 batchSize
) internal override;
```

## State Transition Logic

### ALIVE → DECEASED

**Preconditions**:
1. `isHeartbeatMissed(tokenId) == true`
2. `attestationCount >= heirThreshold`
3. Current state is ALIVE

**Actions**:
1. Set `state = DECEASED`
2. Emit `Unlocked(tokenId)`
3. Emit `StateChanged(tokenId, DECEASED)`

**Postconditions**:
- Token is unlocked (`locked(tokenId) == false`)
- Token is transferable
- Original owner loses control
- Heirs gain exclusive control

## Security Considerations

### Access Control

- **heartbeat()**: Only token owner while ALIVE
- **attestDeath()**: Only designated heirs when heartbeat missed
- **mintConsentToken()**: Public (creates new token for caller)

### Invariants Enforced

1. **No resurrection**: State never transitions from DECEASED back to ALIVE
2. **Soulbound while alive**: Transfers revert when state is ALIVE
3. **Threshold required**: State change requires both missed heartbeat AND M attestations
4. **Heir-only attestation**: Only designated heirs can attest
5. **Owner loses control**: After DECEASED, owner cannot heartbeat or update rules

### Timestamp Safety

- Use `block.timestamp` for all time-based logic (safe for ~15-minute precision)
- Heartbeat interval minimum: 60 seconds (prevents MEV/frontrun issues)
- Expiry must be in future at mint time

## Gas Optimization

- Pack small types in structs (State, Audience, Purpose are uint8)
- Use `calldata` for array parameters
- Custom errors instead of revert strings
- Minimal storage writes in hot paths

## Events

```solidity
event ConsentTokenMinted(uint256 indexed tokenId, address indexed owner);
event Heartbeat(uint256 indexed tokenId, uint256 timestamp);
event DeathAttestation(uint256 indexed tokenId, address indexed heir, uint256 timestamp);
event StateChanged(uint256 indexed tokenId, State newState);
event Locked(uint256 tokenId);
event Unlocked(uint256 tokenId);
```

## Integration Points

### SummoningPass Contract
- Calls `getConsentRules(tokenId)` to enforce boundaries
- Calls `state` to verify DECEASED before minting passes
- Calls `heirs` mapping to verify heir authority

### Frontend
- Polls `isHeartbeatMissed()` for UI state
- Displays countdown to next heartbeat
- Shows attestation progress (M-of-N)

### MCP Server
- Reads consent rules to determine allowed scopes
- Checks state before authorizing data access

## Open Questions

1. Should heirs be updatable while ALIVE? (Current: no)
2. Should rules be updatable while ALIVE? (Current: no)
3. Should there be a minimum heartbeat interval to prevent spam? (Current: configurable, suggest 60s min)
4. Should DO_NOT_RESURRECT audience block minting entirely at contract level? (Current: yes, via require check)
