// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {IERC5192} from "./interfaces/IERC5192.sol";
import {ConsentToken} from "./ConsentToken.sol";
import {IERC6551Registry} from "./interfaces/IERC6551.sol";
import {EstateAccount} from "./EstateAccount.sol";
import {IPrivateRulesVerifier} from "./interfaces/IPrivateRulesVerifier.sol";

/// @title SummoningPass
/// @notice ERC-721 + ERC-5192 representing time-limited, revocable access to deceased person's data
/// @dev Non-transferable, bound to grantee address, validity checked on-chain
contract SummoningPass is ERC721, IERC5192 {
    /*//////////////////////////////////////////////////////////////
                                TYPES
    //////////////////////////////////////////////////////////////*/

    struct PassDetails {
        uint256 consentTokenId;
        address grantee;
        uint256 expiry;
        string[] scopes;
        ConsentToken.Audience audience;
        ConsentToken.Purpose purpose;
        bool revoked;
    }

    struct PendingPass {
        uint256 consentTokenId;
        address grantee;
        uint256 expiry;
        string[] scopes;
        ConsentToken.Audience audience;
        ConsentToken.Purpose purpose;
        mapping(address => bool) approvals;
        uint256 approvalCount;
        bool executed;
    }

    /*//////////////////////////////////////////////////////////////
                                ERRORS
    //////////////////////////////////////////////////////////////*/

    error TokenNotDeceased();
    error UnauthorizedHeir();
    error ConsentRulesViolated();
    error ConsentRefused();
    error InvalidExpiry();
    error PassNonTransferable();
    error PassDoesNotExist();
    error AlreadyApproved();
    error AlreadyRevoked();
    error ProposalNotFound();
    error ProposalAlreadyExecuted();
    error InsufficientApprovals();
    error GranteeMustBeHeir();
    error ProofRequired();
    error RulesArePublic();
    error PrivateRulesDisabled();
    error InvalidRulesProof();

    /*//////////////////////////////////////////////////////////////
                                EVENTS
    //////////////////////////////////////////////////////////////*/

    event PassProposed(
        uint256 indexed proposalId,
        uint256 indexed consentTokenId,
        address indexed proposer,
        address grantee,
        uint256 expiry,
        string[] scopes,
        ConsentToken.Audience audience,
        ConsentToken.Purpose purpose
    );

    event PassApproved(
        uint256 indexed proposalId,
        address indexed approver,
        uint256 approvalCount,
        uint256 requiredApprovals
    );

    event PassMinted(
        uint256 indexed passId,
        uint256 indexed proposalId,
        uint256 indexed consentTokenId,
        address grantee,
        uint256 expiry,
        string[] scopes,
        ConsentToken.Audience audience,
        ConsentToken.Purpose purpose
    );

    event PassRevoked(
        uint256 indexed passId,
        uint256 indexed consentTokenId,
        address indexed revoker,
        uint256 timestamp
    );

    /*//////////////////////////////////////////////////////////////
                                STORAGE
    //////////////////////////////////////////////////////////////*/

    ConsentToken public immutable consentToken;

    /// Spec 9: commercial pass fees go to the consent token's ERC-6551 estate account.
    /// Both zero = fees disabled (every pass is free), as before spec 9.
    IERC6551Registry public immutable estateRegistry;
    address public immutable estateImplementation;
    /// Fees escrowed per proposal until the final approval forwards them, or a refund
    mapping(uint256 => uint256) private _feePaid;
    mapping(uint256 => address) private _feePayer;

    /// Spec 11: verifies an heir's proof that a request fits a token's private rules (zero = disabled)
    IPrivateRulesVerifier public immutable rulesVerifier;

    uint256 private _nextPassId;
    uint256 private _nextProposalId;
    mapping(uint256 => PassDetails) private _passDetails;
    mapping(uint256 => PendingPass) private _pendingPasses;
    /// @dev consentTokenId => grantee => pass IDs, for scope-level vault conditions
    mapping(uint256 => mapping(address => uint256[])) private _passesByGrantee;

    /*//////////////////////////////////////////////////////////////
                              CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/

    /// @notice Initialize SummoningPass contract
    /// @param _consentToken Address of the ConsentToken contract
    constructor(
        address _consentToken,
        address _estateRegistry,
        address _estateImplementation,
        address _rulesVerifier
    ) ERC721("Do Not Resurrect Summoning Pass", "DNR-PASS") {
        consentToken = ConsentToken(_consentToken);
        estateRegistry = IERC6551Registry(_estateRegistry);
        estateImplementation = _estateImplementation;
        rulesVerifier = IPrivateRulesVerifier(_rulesVerifier);
    }

    /*//////////////////////////////////////////////////////////////
                        ESTATE FEES (SPEC 9)
    //////////////////////////////////////////////////////////////*/

    error FeesDisabled();
    error PrivatePassIsFree();
    error FeeNotPaid(uint256 required);
    error NotFeePayer();
    error NotRefundable();
    error FeeTransferFailed();

    event PassFeePaid(uint256 indexed proposalId, address indexed payer, uint256 amount);
    event PassFeeForwarded(uint256 indexed proposalId, address indexed estate, uint256 amount);
    event PassFeeRefunded(uint256 indexed proposalId, address indexed payer, uint256 amount);

    function feesEnabled() public view returns (bool) {
        return address(estateRegistry) != address(0) && estateImplementation != address(0);
    }

    /// @notice The estate (ERC-6551 account) of a consent token, whether or not it exists yet
    function estateOf(uint256 consentTokenId) public view returns (address) {
        return estateRegistry.account(estateImplementation, bytes32(0), block.chainid, address(consentToken), consentTokenId);
    }

    /// @notice The least a commercial pass for this token must pay its estate (0 until the owner sets one)
    function requiredFee(uint256 consentTokenId) public view returns (uint256) {
        if (!feesEnabled()) return 0;
        address estate = estateOf(consentTokenId);
        return estate.code.length == 0 ? 0 : EstateAccount(payable(estate)).minimumFee();
    }

    /// @notice Pay a commercial proposal's fee into escrow. One payer per proposal (usually the grantee).
    function payPassFee(uint256 proposalId) external payable {
        if (!feesEnabled()) revert FeesDisabled();
        PendingPass storage proposal = _pendingPasses[proposalId];
        if (proposal.grantee == address(0)) revert ProposalNotFound();
        if (proposal.executed) revert ProposalAlreadyExecuted();
        if (proposal.purpose != ConsentToken.Purpose.COMMERCIAL) revert PrivatePassIsFree();
        address payer = _feePayer[proposalId];
        if (payer != address(0) && payer != msg.sender) revert NotFeePayer();
        _feePayer[proposalId] = msg.sender;
        _feePaid[proposalId] += msg.value;
        emit PassFeePaid(proposalId, msg.sender, msg.value);
    }

    /// @notice Get an escrowed fee back once the proposal can no longer be executed
    function refundPassFee(uint256 proposalId) external {
        PendingPass storage proposal = _pendingPasses[proposalId];
        if (proposal.executed || proposal.expiry > block.timestamp) revert NotRefundable();
        address payer = _feePayer[proposalId];
        if (msg.sender != payer) revert NotFeePayer();
        uint256 amount = _feePaid[proposalId];
        if (amount == 0) revert NotRefundable();
        _feePaid[proposalId] = 0;
        (bool ok,) = payer.call{value: amount}("");
        if (!ok) revert FeeTransferFailed();
        emit PassFeeRefunded(proposalId, payer, amount);
    }

    function feePaid(uint256 proposalId) external view returns (uint256 amount, address payer) {
        return (_feePaid[proposalId], _feePayer[proposalId]);
    }

    /*//////////////////////////////////////////////////////////////
                      PROPOSE & APPROVE MINTING
    //////////////////////////////////////////////////////////////*/

    /// @notice Propose a summoning pass (requires heir threshold approvals)
    /// @param consentTokenId Associated consent token ID
    /// @param grantee Address that will receive access
    /// @param expiry Unix timestamp when pass expires
    /// @param scopes Requested scopes (must be ⊆ consent scopes)
    /// @param audience Requested audience (must be ≤ consent audience)
    /// @param purpose Requested purpose (must be ≤ consent purpose)
    /// @return proposalId Proposal ID for tracking approvals
    function proposePass(
        uint256 consentTokenId,
        address grantee,
        uint256 expiry,
        string[] memory scopes,
        ConsentToken.Audience audience,
        ConsentToken.Purpose purpose
    ) external returns (uint256 proposalId) {
        // Get consent rules
        (
            string[] memory consentScopes,
            ConsentToken.Audience consentAudience,
            ConsentToken.Purpose consentPurpose,
            uint256 consentExpiry,
            ConsentToken.State state
        ) = consentToken.getConsentRules(consentTokenId);

        // Check token is DECEASED
        if (state != ConsentToken.State.DECEASED) revert TokenNotDeceased();

        // Spec 11: a token with private rules needs a proof (proposePassWithProof)
        if (consentToken.rulesCommitment(consentTokenId) != bytes32(0)) revert ProofRequired();
        
        // P7: Check consent audience is not DO_NOT_RESURRECT
        if (consentAudience == ConsentToken.Audience.DO_NOT_RESURRECT) {
            revert ConsentRefused();
        }

        // Check caller is a designated heir
        if (!consentToken.isHeir(consentTokenId, msg.sender)) {
            revert UnauthorizedHeir();
        }

        // Validate expiry
        if (expiry <= block.timestamp || expiry > consentExpiry) {
            revert InvalidExpiry();
        }

        // Validate scopes (requested must be subset of consent)
        for (uint256 i = 0; i < scopes.length; i++) {
            bool scopeAllowed = false;
            for (uint256 j = 0; j < consentScopes.length; j++) {
                if (
                    keccak256(abi.encodePacked(scopes[i]))
                        == keccak256(abi.encodePacked(consentScopes[j]))
                ) {
                    scopeAllowed = true;
                    break;
                }
            }
            if (!scopeAllowed) revert ConsentRulesViolated();
        }

        // Validate audience with explicit allow-table
        // FAMILY_ONLY (0) -> only FAMILY_ONLY allowed
        // ANYONE (1) -> both FAMILY_ONLY and ANYONE allowed
        // DO_NOT_RESURRECT (2) -> already rejected above
        if (consentAudience == ConsentToken.Audience.FAMILY_ONLY) {
            if (audience != ConsentToken.Audience.FAMILY_ONLY) {
                revert ConsentRulesViolated();
            }
        } else if (consentAudience == ConsentToken.Audience.ANYONE) {
            // Can request either FAMILY_ONLY or ANYONE
            if (
                audience != ConsentToken.Audience.FAMILY_ONLY
                    && audience != ConsentToken.Audience.ANYONE
            ) {
                revert ConsentRulesViolated();
            }
        }
        
        // If FAMILY_ONLY, grantee must be an heir
        if (audience == ConsentToken.Audience.FAMILY_ONLY) {
            if (!consentToken.isHeir(consentTokenId, grantee)) {
                revert GranteeMustBeHeir();
            }
        }

        // Validate purpose (PRIVATE can only request PRIVATE, COMMERCIAL can request either)
        if (consentPurpose == ConsentToken.Purpose.PRIVATE) {
            if (purpose != ConsentToken.Purpose.PRIVATE) {
                revert ConsentRulesViolated();
            }
        }
        // If consentPurpose is COMMERCIAL, any purpose is allowed

        proposalId = _storeProposal(consentTokenId, grantee, expiry, scopes, audience, purpose);
    }

    /// @notice Spec 11: propose a pass for a token with private rules. `proof` shows, in zero
    /// knowledge, that the request (scopes, audience, purpose) fits the committed rules. It is bound
    /// to the commitment and the request, so it cannot be reused for anything else.
    /// Scopes are drawn from text, voice and likeness (the circuit's bitmask: 1, 2, 4).
    function proposePassWithProof(
        uint256 consentTokenId,
        address grantee,
        uint256 expiry,
        string[] memory scopes,
        ConsentToken.Audience audience,
        ConsentToken.Purpose purpose,
        bytes calldata proof
    ) external returns (uint256 proposalId) {
        if (address(rulesVerifier) == address(0)) revert PrivateRulesDisabled();
        bytes32 commitment = consentToken.rulesCommitment(consentTokenId);
        if (commitment == bytes32(0)) revert RulesArePublic();

        (, , , uint256 consentExpiry, ConsentToken.State state) = consentToken.getConsentRules(consentTokenId);
        if (state != ConsentToken.State.DECEASED) revert TokenNotDeceased();
        if (!consentToken.isHeir(consentTokenId, msg.sender)) revert UnauthorizedHeir();
        if (expiry <= block.timestamp || expiry > consentExpiry) revert InvalidExpiry();
        if (audience == ConsentToken.Audience.DO_NOT_RESURRECT) revert ConsentRulesViolated();
        if (audience == ConsentToken.Audience.FAMILY_ONLY && !consentToken.isHeir(consentTokenId, grantee)) {
            revert GranteeMustBeHeir();
        }

        bytes32[] memory inputs = new bytes32[](4);
        inputs[0] = commitment;
        inputs[1] = bytes32(scopeMask(scopes));
        inputs[2] = bytes32(uint256(audience));
        inputs[3] = bytes32(uint256(purpose));
        // The generated verifier reverts on some malformed proofs and returns false on others
        try rulesVerifier.verify(proof, inputs) returns (bool ok) {
            if (!ok) revert InvalidRulesProof();
        } catch {
            revert InvalidRulesProof();
        }

        proposalId = _storeProposal(consentTokenId, grantee, expiry, scopes, audience, purpose);
    }

    /// @notice Spec 11: the circuit's bitmask for a scope list (text 1, voice 2, likeness 4)
    function scopeMask(string[] memory scopes) public pure returns (uint256 mask) {
        if (scopes.length == 0) revert ConsentRulesViolated();
        for (uint256 i = 0; i < scopes.length; i++) {
            bytes32 h = keccak256(bytes(scopes[i]));
            uint256 bit;
            if (h == keccak256("text")) bit = 1;
            else if (h == keccak256("voice")) bit = 2;
            else if (h == keccak256("likeness")) bit = 4;
            else revert ConsentRulesViolated();
            if (mask & bit != 0) revert ConsentRulesViolated(); // no duplicates: the pass lists each scope once
            mask |= bit;
        }
    }

    /// @dev Store a checked proposal, auto-approve the proposer, and execute at threshold 1
    function _storeProposal(
        uint256 consentTokenId,
        address grantee,
        uint256 expiry,
        string[] memory scopes,
        ConsentToken.Audience audience,
        ConsentToken.Purpose purpose
    ) private returns (uint256 proposalId) {
        proposalId = _nextProposalId++;
        PendingPass storage proposal = _pendingPasses[proposalId];
        proposal.consentTokenId = consentTokenId;
        proposal.grantee = grantee;
        proposal.expiry = expiry;
        proposal.scopes = scopes;
        proposal.audience = audience;
        proposal.purpose = purpose;
        proposal.executed = false;

        // Auto-approve from proposer
        proposal.approvals[msg.sender] = true;
        proposal.approvalCount = 1;

        emit PassProposed(
            proposalId,
            consentTokenId,
            msg.sender,
            grantee,
            expiry,
            scopes,
            audience,
            purpose
        );

        (, , , uint256 heirThreshold, ) = consentToken.getHeartbeatConfig(consentTokenId);

        emit PassApproved(proposalId, msg.sender, 1, heirThreshold);

        // If threshold is 1, execute immediately
        if (heirThreshold == 1) {
            _executeProposal(proposalId);
        }
    }

    /// @notice Approve a pending pass proposal
    /// @param proposalId Proposal ID
    function approvePass(uint256 proposalId) external {
        PendingPass storage proposal = _pendingPasses[proposalId];
        if (proposal.grantee == address(0)) revert ProposalNotFound();
        if (proposal.executed) revert ProposalAlreadyExecuted();

        // Check caller is a designated heir
        if (!consentToken.isHeir(proposal.consentTokenId, msg.sender)) {
            revert UnauthorizedHeir();
        }

        // Check not already approved
        if (proposal.approvals[msg.sender]) revert AlreadyApproved();
        
        // Re-validate expiry and consent expiry (time may have passed)
        (, , , uint256 consentExpiry, ConsentToken.State state) = 
            consentToken.getConsentRules(proposal.consentTokenId);
        
        if (state != ConsentToken.State.DECEASED) revert TokenNotDeceased();
        if (proposal.expiry <= block.timestamp || proposal.expiry > consentExpiry) {
            revert InvalidExpiry();
        }

        // Record approval
        proposal.approvals[msg.sender] = true;
        proposal.approvalCount++;

        (, , , uint256 heirThreshold, ) = consentToken.getHeartbeatConfig(proposal.consentTokenId);

        emit PassApproved(proposalId, msg.sender, proposal.approvalCount, heirThreshold);

        // Execute if threshold reached
        if (proposal.approvalCount >= heirThreshold) {
            _executeProposal(proposalId);
        }
    }

    /// @dev Execute approved proposal and mint pass
    function _executeProposal(uint256 proposalId) private {
        PendingPass storage proposal = _pendingPasses[proposalId];
        
        (, , , uint256 heirThreshold, ) = consentToken.getHeartbeatConfig(proposal.consentTokenId);
        if (proposal.approvalCount < heirThreshold) revert InsufficientApprovals();

        // Spec 9: a commercial pass must have paid at least the estate's minimum
        uint256 fee;
        if (feesEnabled() && proposal.purpose == ConsentToken.Purpose.COMMERCIAL) {
            uint256 required = requiredFee(proposal.consentTokenId);
            fee = _feePaid[proposalId];
            if (fee < required) revert FeeNotPaid(required);
            _feePaid[proposalId] = 0;
        }

        proposal.executed = true;

        // Allocate passId and store details BEFORE mint (CEI)
        uint256 passId = _nextPassId++;
        _passDetails[passId] = PassDetails({
            consentTokenId: proposal.consentTokenId,
            grantee: proposal.grantee,
            expiry: proposal.expiry,
            scopes: proposal.scopes,
            audience: proposal.audience,
            purpose: proposal.purpose,
            revoked: false
        });
        _passesByGrantee[proposal.consentTokenId][proposal.grantee].push(passId);

        // External calls last: the fee to the estate (created on first use), then the mint
        if (fee > 0) {
            address estate = estateRegistry.createAccount(
                estateImplementation, bytes32(0), block.chainid, address(consentToken), proposal.consentTokenId
            );
            (bool ok,) = estate.call{value: fee}("");
            if (!ok) revert FeeTransferFailed();
            emit PassFeeForwarded(proposalId, estate, fee);
        }

        // Mint pass (external call last)
        _safeMint(proposal.grantee, passId);

        emit PassMinted(
            passId,
            proposalId,
            proposal.consentTokenId,
            proposal.grantee,
            proposal.expiry,
            proposal.scopes,
            proposal.audience,
            proposal.purpose
        );
        emit Locked(passId);
    }

    /*//////////////////////////////////////////////////////////////
                          REVOKE FUNCTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Revoke a summoning pass, immediately terminating access
    /// @dev Any one heir can revoke
    /// @param passId Summoning pass ID
    function revokePass(uint256 passId) external {
        PassDetails storage pass = _passDetails[passId];
        if (pass.grantee == address(0)) revert PassDoesNotExist();
        if (pass.revoked) revert AlreadyRevoked();

        // Check caller is a designated heir (using optimized isHeir)
        if (!consentToken.isHeir(pass.consentTokenId, msg.sender)) {
            revert UnauthorizedHeir();
        }

        // Revoke pass
        pass.revoked = true;
        emit PassRevoked(passId, pass.consentTokenId, msg.sender, block.timestamp);
    }

    /*//////////////////////////////////////////////////////////////
                          VALIDITY CHECK
    //////////////////////////////////////////////////////////////*/

    /// @notice Single source of truth for pass validity
    /// @param passId Summoning pass ID
    /// @return True if valid, false otherwise
    function isValid(uint256 passId) external view returns (bool) {
        return _isValid(passId);
    }

    /// @notice Whether `grantee` holds at least one valid pass for `consentTokenId` that includes a scope
    /// @dev Used as the vault's decryption condition, which is fixed when memories are sealed
    ///      (before any pass exists). Validity is exactly `isValid`, so it stays the single source of truth.
    ///      The scope is passed as keccak256 of its name because the vault's condition language has no string type.
    /// @param grantee Address that would read the vault
    /// @param consentTokenId Consent token the vault belongs to
    /// @param scopeHash keccak256 of the scope name, e.g. keccak256("text")
    /// @return True if some pass for this grantee and token is valid and includes the scope
    function hasValidPass(address grantee, uint256 consentTokenId, bytes32 scopeHash)
        external
        view
        returns (bool)
    {
        uint256[] storage ids = _passesByGrantee[consentTokenId][grantee];
        for (uint256 i = 0; i < ids.length; i++) {
            if (!_isValid(ids[i])) continue;
            string[] storage passScopes = _passDetails[ids[i]].scopes;
            for (uint256 j = 0; j < passScopes.length; j++) {
                if (keccak256(bytes(passScopes[j])) == scopeHash) return true;
            }
        }
        return false;
    }

    /// @notice Pass IDs ever minted to `grantee` for `consentTokenId`, valid or not
    /// @param consentTokenId Consent token ID
    /// @param grantee Grantee address
    /// @return Pass IDs in mint order
    function passesOf(uint256 consentTokenId, address grantee) external view returns (uint256[] memory) {
        return _passesByGrantee[consentTokenId][grantee];
    }

    /// @dev Validity rules shared by `isValid` and `hasValidPass`
    function _isValid(uint256 passId) private view returns (bool) {
        PassDetails storage pass = _passDetails[passId];

        // Pass must exist
        if (pass.grantee == address(0)) return false;

        // Pass must not be revoked
        if (pass.revoked) return false;

        // Pass must not be expired
        if (block.timestamp > pass.expiry) return false;

        // Associated consent token must be DECEASED
        (, , , , ConsentToken.State state) = consentToken.getConsentRules(pass.consentTokenId);
        if (state != ConsentToken.State.DECEASED) return false;

        return true;
    }

    /*//////////////////////////////////////////////////////////////
                            VIEW FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Read pass details
    /// @param passId Summoning pass ID
    /// @return consentTokenId Associated consent token ID
    /// @return grantee Grantee address
    /// @return expiry Expiry timestamp
    /// @return scopes Allowed scopes
    /// @return audience Audience restriction
    /// @return purpose Purpose restriction
    /// @return revoked Revocation status
    function getPassDetails(uint256 passId)
        external
        view
        returns (
            uint256 consentTokenId,
            address grantee,
            uint256 expiry,
            string[] memory scopes,
            ConsentToken.Audience audience,
            ConsentToken.Purpose purpose,
            bool revoked
        )
    {
        PassDetails storage pass = _passDetails[passId];
        return (
            pass.consentTokenId,
            pass.grantee,
            pass.expiry,
            pass.scopes,
            pass.audience,
            pass.purpose,
            pass.revoked
        );
    }

    /// @notice Get pending proposal details
    /// @param proposalId Proposal ID
    /// @return consentTokenId Associated consent token ID
    /// @return grantee Grantee address
    /// @return expiry Expiry timestamp
    /// @return scopes Allowed scopes
    /// @return approvalCount Current approval count
    /// @return executed Whether proposal has been executed
    function getProposal(uint256 proposalId)
        external
        view
        returns (
            uint256 consentTokenId,
            address grantee,
            uint256 expiry,
            string[] memory scopes,
            uint256 approvalCount,
            bool executed
        )
    {
        PendingPass storage proposal = _pendingPasses[proposalId];
        return (
            proposal.consentTokenId,
            proposal.grantee,
            proposal.expiry,
            proposal.scopes,
            proposal.approvalCount,
            proposal.executed
        );
    }

    /*//////////////////////////////////////////////////////////////
                        ERC-5192 IMPLEMENTATION
    //////////////////////////////////////////////////////////////*/

    /// @notice Check if token is locked (non-transferable)
    /// @return Always true (passes are always locked)
    function locked(uint256) external pure returns (bool) {
        return true;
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

    /// @dev Override transfer functions to make passes non-transferable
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

        // Block all transfers after minting
        revert PassNonTransferable();
    }
}
