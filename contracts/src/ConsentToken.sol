// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC5192} from "./interfaces/IERC5192.sol";

/// @title ConsentToken
/// @notice ERC-721 + ERC-5192 soulbound token representing afterlife consent rules
/// @dev Token is locked (non-transferable) while ALIVE, unlocks when DECEASED
contract ConsentToken is ERC721, IERC5192 {
    /*//////////////////////////////////////////////////////////////
                                TYPES
    //////////////////////////////////////////////////////////////*/

    enum State {
        ALIVE,
        DECEASED
    }

    enum Audience {
        FAMILY_ONLY,
        ANYONE,
        DO_NOT_RESURRECT
    }

    enum Purpose {
        PRIVATE,
        COMMERCIAL
    }

    struct ConsentRules {
        string[] scopes; // e.g., ["voice", "text", "likeness"]
        Audience audience;
        Purpose purpose;
        uint256 expiry; // Unix timestamp
        State state;
    }

    struct HeartbeatConfig {
        uint256 lastHeartbeat;
        uint256 interval; // Seconds between heartbeats (minimum 60)
        address[] heirs;
        uint256 heirThreshold; // M-of-N threshold
        uint256 attestationEpoch; // Incremented on heartbeat to invalidate stale attestations
        mapping(uint256 => mapping(address => bool)) epochAttestations; // epoch => heir => attested
        uint256 attestationCount;
    }

    /*//////////////////////////////////////////////////////////////
                                ERRORS
    //////////////////////////////////////////////////////////////*/

    error TokenLocked();
    error UnauthorizedHeir();
    error HeartbeatNotMissed();
    error AlreadyAttestedByThisHeir();
    error TokenNotAlive();
    error TokenNotDeceased();
    error OnlyOwnerCanHeartbeat();
    error OnlyOwner();
    error InvalidHeirThreshold();
    error InvalidHeir();
    error TooManyHeirs();
    error InvalidExpiry();
    error EmptyScopes();
    error InvalidInterval();

    /*//////////////////////////////////////////////////////////////
                                EVENTS
    //////////////////////////////////////////////////////////////*/

    event Heartbeat(uint256 indexed tokenId, uint256 timestamp, uint256 newEpoch);
    event DeathAttestation(uint256 indexed tokenId, address indexed heir, uint256 attestationCount, uint256 epoch);
    event StateChanged(uint256 indexed tokenId, State newState);
    event RulesUpdated(uint256 indexed tokenId);
    event HeirsUpdated(uint256 indexed tokenId);

    /*//////////////////////////////////////////////////////////////
                                STORAGE
    //////////////////////////////////////////////////////////////*/

    uint256 private _nextTokenId;
    mapping(uint256 => ConsentRules) private _consentRules;
    mapping(uint256 => HeartbeatConfig) private _heartbeatConfig;
    mapping(uint256 => mapping(address => bool)) private _isHeir;
    
    /// @notice Special address to hold DECEASED tokens (estate custody)
    /// @dev Prevents deceased owner's compromised key from moving the token
    address public constant ESTATE_CUSTODY = address(0xDeaD0000000000000000000000000000DeCEa5ed);

    /*//////////////////////////////////////////////////////////////
                              CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/

    constructor() ERC721("Do Not Resurrect Consent", "DNR") {}

    /*//////////////////////////////////////////////////////////////
                            MINT FUNCTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Mint a new consent token with rules and heir configuration
    /// @param scopes Array of allowed scopes (e.g., ["voice", "text", "likeness"])
    /// @param audience FAMILY_ONLY (0), ANYONE (1), or DO_NOT_RESURRECT (2)
    /// @param purpose PRIVATE (0) or COMMERCIAL (1)
    /// @param expiry Unix timestamp after which no new passes can be minted
    /// @param heirs Array of heir addresses
    /// @param heirThreshold M-of-N threshold for death attestation
    /// @param heartbeatInterval Seconds between required heartbeats (minimum 60)
    /// @return tokenId Token ID of newly minted consent token
    function mint(
        string[] memory scopes,
        Audience audience,
        Purpose purpose,
        uint256 expiry,
        address[] memory heirs,
        uint256 heirThreshold,
        uint256 heartbeatInterval
    ) external returns (uint256 tokenId) {
        // Input validation
        if (scopes.length == 0) revert EmptyScopes();
        if (expiry <= block.timestamp) revert InvalidExpiry();
        if (heirThreshold == 0 || heirThreshold > heirs.length) {
            revert InvalidHeirThreshold();
        }
        if (heartbeatInterval < 60) revert InvalidInterval();
        if (heirs.length > 10) revert TooManyHeirs();
        
        // Validate heirs
        _validateHeirs(heirs, msg.sender);

        tokenId = _nextTokenId++;
        
        // Store consent rules BEFORE minting (CEI)
        _consentRules[tokenId] = ConsentRules({
            scopes: scopes,
            audience: audience,
            purpose: purpose,
            expiry: expiry,
            state: State.ALIVE
        });

        // Initialize heartbeat config
        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        config.lastHeartbeat = block.timestamp;
        config.interval = heartbeatInterval;
        config.heirs = heirs;
        config.heirThreshold = heirThreshold;
        config.attestationEpoch = 0;
        config.attestationCount = 0;
        
        // Build isHeir mapping
        for (uint256 i = 0; i < heirs.length; i++) {
            _isHeir[tokenId][heirs[i]] = true;
        }

        // Mint token AFTER state updates (CEI)
        _safeMint(msg.sender, tokenId);

        emit Locked(tokenId);
    }

    /*//////////////////////////////////////////////////////////////
                          HEARTBEAT FUNCTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Update heartbeat timestamp to prove liveness
    /// @dev Increments attestation epoch to invalidate prior attestations
    /// @param tokenId Consent token ID
    function heartbeat(uint256 tokenId) external {
        if (ownerOf(tokenId) != msg.sender) revert OnlyOwnerCanHeartbeat();
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();

        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        config.lastHeartbeat = block.timestamp;
        
        // Invalidate all prior attestations by incrementing epoch
        config.attestationEpoch++;
        config.attestationCount = 0;

        emit Heartbeat(tokenId, block.timestamp, config.attestationEpoch);
    }

    /*//////////////////////////////////////////////////////////////
                        DEATH ATTESTATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Heir attests that token owner is deceased
    /// @param tokenId Consent token ID
    function attestDeath(uint256 tokenId) external {
        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        ConsentRules storage rules = _consentRules[tokenId];

        // Check caller is a designated heir (using mapping for gas efficiency)
        if (!_isHeir[tokenId][msg.sender]) revert UnauthorizedHeir();

        // Check token is ALIVE
        if (rules.state != State.ALIVE) revert TokenNotAlive();

        // Check heartbeat is missed
        if (block.timestamp <= config.lastHeartbeat + config.interval) {
            revert HeartbeatNotMissed();
        }

        uint256 currentEpoch = config.attestationEpoch;

        // Check heir hasn't already attested in THIS epoch
        if (config.epochAttestations[currentEpoch][msg.sender]) {
            revert AlreadyAttestedByThisHeir();
        }

        // Record attestation for current epoch
        config.epochAttestations[currentEpoch][msg.sender] = true;
        config.attestationCount++;

        emit DeathAttestation(tokenId, msg.sender, config.attestationCount, currentEpoch);

        // Check if threshold reached
        if (config.attestationCount >= config.heirThreshold) {
            rules.state = State.DECEASED;
            emit StateChanged(tokenId, State.DECEASED);
            emit Unlocked(tokenId);
            
            // Transfer to estate custody to prevent deceased owner from moving token
            // CEI: state changes complete, now external call
            address originalOwner = ownerOf(tokenId);
            _update(ESTATE_CUSTODY, tokenId, originalOwner);
        }
    }

    /*//////////////////////////////////////////////////////////////
                        UPDATE FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Update consent rules while ALIVE
    /// @param tokenId Consent token ID
    /// @param scopes New scopes array
    /// @param audience New audience restriction
    /// @param purpose New purpose restriction
    /// @param expiry New expiry timestamp
    function updateRules(
        uint256 tokenId,
        string[] memory scopes,
        Audience audience,
        Purpose purpose,
        uint256 expiry
    ) external {
        if (ownerOf(tokenId) != msg.sender) revert OnlyOwner();
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        if (scopes.length == 0) revert EmptyScopes();
        if (expiry <= block.timestamp) revert InvalidExpiry();

        ConsentRules storage rules = _consentRules[tokenId];
        rules.scopes = scopes;
        rules.audience = audience;
        rules.purpose = purpose;
        rules.expiry = expiry;

        emit RulesUpdated(tokenId);
    }

    /// @notice Update heirs while ALIVE
    /// @param tokenId Consent token ID
    /// @param heirs New heir addresses
    /// @param heirThreshold New M-of-N threshold
    function updateHeirs(
        uint256 tokenId,
        address[] memory heirs,
        uint256 heirThreshold
    ) external {
        if (ownerOf(tokenId) != msg.sender) revert OnlyOwner();
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        if (heirThreshold == 0 || heirThreshold > heirs.length) {
            revert InvalidHeirThreshold();
        }
        if (heirs.length > 10) revert TooManyHeirs();
        
        _validateHeirs(heirs, msg.sender);

        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        
        // Clear old heir mappings
        for (uint256 i = 0; i < config.heirs.length; i++) {
            delete _isHeir[tokenId][config.heirs[i]];
        }
        
        // Set new heirs
        config.heirs = heirs;
        config.heirThreshold = heirThreshold;
        
        // Build new isHeir mapping
        for (uint256 i = 0; i < heirs.length; i++) {
            _isHeir[tokenId][heirs[i]] = true;
        }
        
        // Reset attestations (new heir set = new epoch conceptually)
        config.attestationEpoch++;
        config.attestationCount = 0;

        emit HeirsUpdated(tokenId);
    }

    /*//////////////////////////////////////////////////////////////
                            VIEW FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Read consent rules and current state
    /// @param tokenId Consent token ID
    /// @return scopes Array of allowed scopes
    /// @return audience Audience restriction
    /// @return purpose Purpose restriction
    /// @return expiry Expiry timestamp
    /// @return state Current token state
    function getConsentRules(uint256 tokenId)
        external
        view
        returns (
            string[] memory scopes,
            Audience audience,
            Purpose purpose,
            uint256 expiry,
            State state
        )
    {
        ConsentRules storage rules = _consentRules[tokenId];
        return (rules.scopes, rules.audience, rules.purpose, rules.expiry, rules.state);
    }

    /// @notice Get heartbeat configuration
    /// @param tokenId Consent token ID
    /// @return lastHeartbeat Timestamp of last heartbeat
    /// @return interval Heartbeat interval in seconds
    /// @return heirs Array of heir addresses
    /// @return heirThreshold M-of-N threshold
    /// @return attestationCount Current attestation count
    function getHeartbeatConfig(uint256 tokenId)
        external
        view
        returns (
            uint256 lastHeartbeat,
            uint256 interval,
            address[] memory heirs,
            uint256 heirThreshold,
            uint256 attestationCount
        )
    {
        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        return (
            config.lastHeartbeat,
            config.interval,
            config.heirs,
            config.heirThreshold,
            config.attestationCount
        );
    }

    /// @notice Check if an address has attested death for a token in current epoch
    /// @param tokenId Consent token ID
    /// @param heir Heir address
    /// @return True if heir has attested in current epoch
    function hasAttestedDeath(uint256 tokenId, address heir) external view returns (bool) {
        uint256 currentEpoch = _heartbeatConfig[tokenId].attestationEpoch;
        return _heartbeatConfig[tokenId].epochAttestations[currentEpoch][heir];
    }

    /// @notice Check if heartbeat is missed
    /// @param tokenId Consent token ID
    /// @return True if heartbeat is missed
    function isHeartbeatMissed(uint256 tokenId) external view returns (bool) {
        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        return block.timestamp > config.lastHeartbeat + config.interval;
    }

    /// @notice Check if an address is a designated heir
    /// @param tokenId Consent token ID
    /// @param heir Address to check
    /// @return True if address is an heir
    function isHeir(uint256 tokenId, address heir) external view returns (bool) {
        return _isHeir[tokenId][heir];
    }

    /// @notice Get current attestation epoch
    /// @param tokenId Consent token ID
    /// @return Current epoch number
    function getAttestationEpoch(uint256 tokenId) external view returns (uint256) {
        return _heartbeatConfig[tokenId].attestationEpoch;
    }

    /*//////////////////////////////////////////////////////////////
                        ERC-5192 IMPLEMENTATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Check if token is locked (non-transferable)
    /// @param tokenId Consent token ID
    /// @return True if ALIVE (locked), false if DECEASED (unlocked)
    function locked(uint256 tokenId) external view returns (bool) {
        return _consentRules[tokenId].state == State.ALIVE;
    }

    /// @notice ERC-165 interface support
    /// @param interfaceId Interface identifier
    /// @return True if interface is supported
    function supportsInterface(bytes4 interfaceId)
        public
        view
        override
        returns (bool)
    {
        return interfaceId == 0xb45a3c0e || // ERC-5192
            super.supportsInterface(interfaceId);
    }

    /*//////////////////////////////////////////////////////////////
                        TRANSFER RESTRICTIONS
    //////////////////////////////////////////////////////////////*/

    /// @dev Override transfer functions to enforce soulbound behavior
    function _update(address to, uint256 tokenId, address auth)
        internal
        override
        returns (address)
    {
        address from = _ownerOf(tokenId);

        // Allow minting (from == address(0))
        if (from == address(0)) {
            return super._update(to, tokenId, auth);
        }

        // Block transfers if token is ALIVE (locked)
        if (_consentRules[tokenId].state == State.ALIVE) {
            revert TokenLocked();
        }

        return super._update(to, tokenId, auth);
    }

    /*//////////////////////////////////////////////////////////////
                        INTERNAL HELPERS
    //////////////////////////////////////////////////////////////*/

    /// @dev Validate heir array
    function _validateHeirs(address[] memory heirs, address owner) private pure {
        for (uint256 i = 0; i < heirs.length; i++) {
            // Heir cannot be zero address
            if (heirs[i] == address(0)) revert InvalidHeir();
            
            // Heir cannot be the owner
            if (heirs[i] == owner) revert InvalidHeir();
            
            // Check for duplicates
            for (uint256 j = i + 1; j < heirs.length; j++) {
                if (heirs[i] == heirs[j]) revert InvalidHeir();
            }
        }
    }
}
