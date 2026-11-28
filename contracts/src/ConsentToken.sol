// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC5192} from "./interfaces/IERC5192.sol";
import {IEAS, Attestation} from "./interfaces/IEAS.sol";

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

    /// Spec 8 (death proof). Enabled when registrars is non-empty.
    struct DeathProof {
        address[] registrars; // 1-3 addresses the owner trusts to attest the death (registry or notary stand-in)
        uint64 challengeWindow; // seconds the owner has to cancel a fully proven claim
        uint64 claimOpenedAt; // 0 = no open claim
        uint64 quorumAt; // when N heirs had attested on the open claim
        uint64 proofAt; // when a valid registrar attestation was submitted
        bytes32 proofUid; // the EAS attestation UID
        address[] claimAttesters; // heirs who attested on the open claim (flagged if it is cancelled)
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
    error DeathProofNotEnabled();
    error NoOpenClaim();
    error ClaimIsOpen();
    error QuorumNotReached();
    error DeathProofMissing();
    error InvalidDeathProof();
    error ChallengeWindowOpen(uint256 endsAt);
    error InvalidRegistrars();
    error InvalidChallengeWindow();
    error InvalidCommitment();

    /*//////////////////////////////////////////////////////////////
                                EVENTS
    //////////////////////////////////////////////////////////////*/

    event Heartbeat(uint256 indexed tokenId, uint256 timestamp, uint256 newEpoch);
    event DeathAttestation(uint256 indexed tokenId, address indexed heir, uint256 attestationCount, uint256 epoch);
    event StateChanged(uint256 indexed tokenId, State newState);
    event RulesUpdated(uint256 indexed tokenId);
    event HeirsUpdated(uint256 indexed tokenId);
    event DeathProofConfigured(uint256 indexed tokenId, address[] registrars, uint64 challengeWindow);
    event ClaimOpened(uint256 indexed tokenId, uint256 indexed epoch, uint256 openedAt);
    event ClaimQuorumReached(uint256 indexed tokenId, uint256 indexed epoch, uint256 at);
    event DeathProofSubmitted(uint256 indexed tokenId, uint256 indexed epoch, bytes32 uid, address indexed registrar);
    /// Emitted when the owner shows they are alive during a claim. `attesters` are the heirs who attested on it.
    event ClaimCancelled(uint256 indexed tokenId, uint256 indexed epoch, address[] attesters);
    /// Spec 11: the token's rules are private; only this commitment is on chain (zero = rules are public again)
    event PrivateRulesSet(uint256 indexed tokenId, bytes32 commitment);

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

    mapping(uint256 => DeathProof) private _deathProof;

    /// Ethereum Attestation Service and DNR's death schema ("address consentToken,uint256 tokenId")
    IEAS public immutable eas;
    bytes32 public immutable deathSchema;

    /// Spec 11: Poseidon(scopes bitmask, audience, purpose, salt) for tokens with private rules, else zero
    mapping(uint256 => bytes32) private _rulesCommitment;
    /// The BN254 scalar field: a commitment must be a field element to be a proof's public input
    uint256 private constant SNARK_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    uint64 public constant MIN_CHALLENGE_WINDOW = 120; // 2 minutes (demo mode)
    uint64 public constant MAX_CHALLENGE_WINDOW = 30 days;

    /*//////////////////////////////////////////////////////////////
                              CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/

    constructor(IEAS eas_, bytes32 deathSchema_) ERC721("Do Not Resurrect Consent", "DNR") {
        eas = eas_;
        deathSchema = deathSchema_;
    }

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
        if (scopes.length == 0) revert EmptyScopes();
        tokenId = _mintConsent(scopes, audience, purpose, expiry, heirs, heirThreshold, heartbeatInterval);
    }

    /// @notice Mint with death proof (spec 8): DECEASED then also needs a registrar's EAS
    /// attestation and an unchallenged window after the heirs' quorum
    function mintWithDeathProof(
        string[] memory scopes,
        Audience audience,
        Purpose purpose,
        uint256 expiry,
        address[] memory heirs,
        uint256 heirThreshold,
        uint256 heartbeatInterval,
        address[] memory registrars,
        uint64 challengeWindow
    ) external returns (uint256 tokenId) {
        if (scopes.length == 0) revert EmptyScopes();
        _validateDeathProof(registrars, challengeWindow);
        tokenId = _mintConsent(scopes, audience, purpose, expiry, heirs, heirThreshold, heartbeatInterval);
        _setDeathProof(tokenId, registrars, challengeWindow);
    }

    /// @notice Spec 11: mint with private rules. Only `commitment` = Poseidon(scopes bitmask, audience,
    /// purpose, salt) goes on chain; heirs prove a pass request fits it (SummoningPass.proposePassWithProof).
    /// `registrars` empty = no death proof; otherwise as mintWithDeathProof.
    function mintPrivate(
        bytes32 commitment,
        uint256 expiry,
        address[] memory heirs,
        uint256 heirThreshold,
        uint256 heartbeatInterval,
        address[] memory registrars,
        uint64 challengeWindow
    ) external returns (uint256 tokenId) {
        _validateCommitment(commitment);
        if (registrars.length > 0) _validateDeathProof(registrars, challengeWindow);
        uint256 nextId = _nextTokenId;
        _rulesCommitment[nextId] = commitment;
        emit PrivateRulesSet(nextId, commitment);
        // Scopes, audience and purpose stay at their zero values: they are not the rules
        tokenId = _mintConsent(new string[](0), Audience.FAMILY_ONLY, Purpose.PRIVATE, expiry, heirs, heirThreshold, heartbeatInterval);
        if (registrars.length > 0) _setDeathProof(tokenId, registrars, challengeWindow);
    }

    /// @notice Spec 11: replace a token's rules with private ones (or a new commitment) while ALIVE
    function updatePrivateRules(uint256 tokenId, bytes32 commitment, uint256 expiry) external {
        if (ownerOf(tokenId) != msg.sender) revert OnlyOwner();
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        _validateCommitment(commitment);
        if (expiry <= block.timestamp) revert InvalidExpiry();

        ConsentRules storage rules = _consentRules[tokenId];
        delete rules.scopes;
        rules.audience = Audience.FAMILY_ONLY;
        rules.purpose = Purpose.PRIVATE;
        rules.expiry = expiry;
        _rulesCommitment[tokenId] = commitment;

        emit PrivateRulesSet(tokenId, commitment);
        emit RulesUpdated(tokenId);
    }

    /// @notice Spec 11: the private-rules commitment, or zero when the rules are public
    function rulesCommitment(uint256 tokenId) external view returns (bytes32) {
        return _rulesCommitment[tokenId];
    }

    /// @notice Spec 11: who may read a token's private rules (the vault's Kavach condition):
    /// the owner, or a designated heir
    function canReadRules(uint256 tokenId, address who) external view returns (bool) {
        return who != address(0) && who != ESTATE_CUSTODY && (_ownerOf(tokenId) == who || _isHeir[tokenId][who]);
    }

    function _validateCommitment(bytes32 commitment) private pure {
        if (commitment == bytes32(0) || uint256(commitment) >= SNARK_FIELD) revert InvalidCommitment();
    }

    function _setDeathProof(uint256 tokenId, address[] memory registrars, uint64 challengeWindow) private {
        DeathProof storage proof = _deathProof[tokenId];
        proof.registrars = registrars;
        proof.challengeWindow = challengeWindow;
        emit DeathProofConfigured(tokenId, registrars, challengeWindow);
    }

    function _mintConsent(
        string[] memory scopes,
        Audience audience,
        Purpose purpose,
        uint256 expiry,
        address[] memory heirs,
        uint256 heirThreshold,
        uint256 heartbeatInterval
    ) internal returns (uint256 tokenId) {
        // Input validation (callers check scopes: private-rules tokens store none)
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

        // Spec 8: the owner is alive, so any open death claim is cancelled and its attesters flagged
        _cancelClaim(tokenId, config.attestationEpoch);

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

        DeathProof storage proof = _deathProof[tokenId];
        if (proof.registrars.length > 0) {
            // Spec 8: attestations open and build a claim; they never make DECEASED on their own
            if (proof.claimOpenedAt == 0) {
                proof.claimOpenedAt = uint64(block.timestamp);
                emit ClaimOpened(tokenId, currentEpoch, block.timestamp);
            }
            proof.claimAttesters.push(msg.sender);
            if (proof.quorumAt == 0 && config.attestationCount >= config.heirThreshold) {
                proof.quorumAt = uint64(block.timestamp);
                emit ClaimQuorumReached(tokenId, currentEpoch, block.timestamp);
            }
            return;
        }

        // Check if threshold reached
        if (config.attestationCount >= config.heirThreshold) {
            _markDeceased(tokenId);
        }
    }

    /*//////////////////////////////////////////////////////////////
                        DEATH PROOF (SPEC 8)
    //////////////////////////////////////////////////////////////*/

    /// @notice Attach a registrar's EAS death attestation to the open claim. Anyone may submit it.
    function submitDeathProof(uint256 tokenId, bytes32 uid) external {
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        DeathProof storage proof = _deathProof[tokenId];
        if (proof.registrars.length == 0) revert DeathProofNotEnabled();
        if (proof.claimOpenedAt == 0) revert NoOpenClaim();

        address registrar = _checkDeathProof(tokenId, uid, proof);
        proof.proofUid = uid;
        if (proof.proofAt == 0) proof.proofAt = uint64(block.timestamp);
        emit DeathProofSubmitted(tokenId, _heartbeatConfig[tokenId].attestationEpoch, uid, registrar);
    }

    /// @notice Make a death-proof token DECEASED once quorum, registrar proof and an
    /// unchallenged window all hold. Anyone may call it.
    function finalizeDeath(uint256 tokenId) external {
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        DeathProof storage proof = _deathProof[tokenId];
        if (proof.registrars.length == 0) revert DeathProofNotEnabled();
        if (proof.claimOpenedAt == 0) revert NoOpenClaim();
        if (proof.quorumAt == 0) revert QuorumNotReached();
        if (proof.proofUid == bytes32(0)) revert DeathProofMissing();
        // Re-check: the attestation may have been revoked or expired since it was submitted
        _checkDeathProof(tokenId, proof.proofUid, proof);

        uint256 start = proof.quorumAt > proof.proofAt ? proof.quorumAt : proof.proofAt;
        uint256 endsAt = start + proof.challengeWindow;
        if (block.timestamp < endsAt) revert ChallengeWindowOpen(endsAt);

        _markDeceased(tokenId);
    }

    /// @notice Owner sets (or, with no registrars, removes) death proof while ALIVE and with no open claim
    function updateDeathProof(uint256 tokenId, address[] memory registrars, uint64 challengeWindow) external {
        if (ownerOf(tokenId) != msg.sender) revert OnlyOwner();
        if (_consentRules[tokenId].state != State.ALIVE) revert TokenNotAlive();
        DeathProof storage proof = _deathProof[tokenId];
        if (proof.claimOpenedAt != 0) revert ClaimIsOpen();
        if (registrars.length > 0) _validateDeathProof(registrars, challengeWindow);

        proof.registrars = registrars;
        proof.challengeWindow = registrars.length > 0 ? challengeWindow : 0;

        // Switching mode starts a fresh epoch, so no attestation carries across modes
        HeartbeatConfig storage config = _heartbeatConfig[tokenId];
        config.attestationEpoch++;
        config.attestationCount = 0;

        emit DeathProofConfigured(tokenId, registrars, proof.challengeWindow);
    }

    function getDeathProof(uint256 tokenId)
        external
        view
        returns (
            address[] memory registrars,
            uint64 challengeWindow,
            uint64 claimOpenedAt,
            uint64 quorumAt,
            uint64 proofAt,
            bytes32 proofUid,
            address[] memory claimAttesters
        )
    {
        DeathProof storage proof = _deathProof[tokenId];
        return (
            proof.registrars,
            proof.challengeWindow,
            proof.claimOpenedAt,
            proof.quorumAt,
            proof.proofAt,
            proof.proofUid,
            proof.claimAttesters
        );
    }

    /// @dev Valid = DNR death schema, names this contract and token, made by one of the token's
    /// registrars, made after the claim opened, not revoked, not expired. Returns the registrar.
    function _checkDeathProof(uint256 tokenId, bytes32 uid, DeathProof storage proof)
        private
        view
        returns (address)
    {
        Attestation memory a = eas.getAttestation(uid);
        if (a.uid != uid || a.uid == bytes32(0)) revert InvalidDeathProof();
        if (a.schema != deathSchema) revert InvalidDeathProof();
        if (a.revocationTime != 0) revert InvalidDeathProof();
        if (a.expirationTime != 0 && a.expirationTime <= block.timestamp) revert InvalidDeathProof();
        if (a.time < proof.claimOpenedAt) revert InvalidDeathProof();
        if (a.data.length != 64) revert InvalidDeathProof();
        (address token, uint256 id) = abi.decode(a.data, (address, uint256));
        if (token != address(this) || id != tokenId) revert InvalidDeathProof();

        for (uint256 i = 0; i < proof.registrars.length; i++) {
            if (proof.registrars[i] == a.attester) return a.attester;
        }
        revert InvalidDeathProof();
    }

    function _cancelClaim(uint256 tokenId, uint256 epoch) private {
        DeathProof storage proof = _deathProof[tokenId];
        if (proof.claimOpenedAt == 0) return;
        emit ClaimCancelled(tokenId, epoch, proof.claimAttesters);
        delete proof.claimAttesters;
        proof.claimOpenedAt = 0;
        proof.quorumAt = 0;
        proof.proofAt = 0;
        proof.proofUid = bytes32(0);
    }

    function _validateDeathProof(address[] memory registrars, uint64 challengeWindow) private pure {
        if (registrars.length == 0 || registrars.length > 3) revert InvalidRegistrars();
        for (uint256 i = 0; i < registrars.length; i++) {
            if (registrars[i] == address(0)) revert InvalidRegistrars();
            for (uint256 j = i + 1; j < registrars.length; j++) {
                if (registrars[i] == registrars[j]) revert InvalidRegistrars();
            }
        }
        if (challengeWindow < MIN_CHALLENGE_WINDOW || challengeWindow > MAX_CHALLENGE_WINDOW) {
            revert InvalidChallengeWindow();
        }
    }

    function _markDeceased(uint256 tokenId) private {
        _consentRules[tokenId].state = State.DECEASED;
        emit StateChanged(tokenId, State.DECEASED);
        emit Unlocked(tokenId);

        // Transfer to estate custody to prevent deceased owner from moving token
        // CEI: state changes complete, now external call
        address originalOwner = ownerOf(tokenId);
        _update(ESTATE_CUSTODY, tokenId, originalOwner);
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

        // Public rules replace any private ones
        if (_rulesCommitment[tokenId] != bytes32(0)) {
            delete _rulesCommitment[tokenId];
            emit PrivateRulesSet(tokenId, bytes32(0));
        }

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
        
        // The owner acted, so an open death claim is cancelled too
        _cancelClaim(tokenId, config.attestationEpoch);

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
