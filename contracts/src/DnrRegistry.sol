// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ConsentToken} from "./ConsentToken.sol";
import {SummoningPass} from "./SummoningPass.sol";

/// @title DnrRegistry
/// @notice Companion records for consent tokens, kept outside ConsentToken so it needs no redeploy.
///  - Spec 12: the IPFS CID of each token's vault index (the sealed memories' ciphertext lives on IPFS)
///  - Spec 13: the hash of each signed C2PA manifest for an AI-generated recording made under a pass
contract DnrRegistry {
    ConsentToken public immutable consentToken;
    SummoningPass public immutable summoningPass;
    /// The service key that signs recordings (DNR's voice service); the only address that may record them
    address public immutable recorder;

    mapping(uint256 => string) private _vaultIndex;
    /// manifest hash => pass it was made under + 1 (0 = never recorded)
    mapping(bytes32 => uint256) private _recordingPass;

    error OnlyOwner();
    error TokenNotAlive();
    error EmptyCid();
    error OnlyRecorder();
    error PassNotValid();
    error AlreadyRecorded();

    event VaultIndexSet(uint256 indexed tokenId, string cid);
    event RecordingSigned(uint256 indexed passId, uint256 indexed consentTokenId, bytes32 indexed manifestHash);

    constructor(address consentToken_, address summoningPass_, address recorder_) {
        consentToken = ConsentToken(consentToken_);
        summoningPass = SummoningPass(summoningPass_);
        recorder = recorder_;
    }

    /// @notice Spec 12: point the token at its latest vault index on IPFS (owner, while alive)
    function setVaultIndex(uint256 tokenId, string calldata cid) external {
        if (consentToken.ownerOf(tokenId) != msg.sender) revert OnlyOwner();
        (,,,, ConsentToken.State state) = consentToken.getConsentRules(tokenId);
        if (state != ConsentToken.State.ALIVE) revert TokenNotAlive();
        if (bytes(cid).length == 0) revert EmptyCid();
        _vaultIndex[tokenId] = cid;
        emit VaultIndexSet(tokenId, cid);
    }

    function vaultIndex(uint256 tokenId) external view returns (string memory) {
        return _vaultIndex[tokenId];
    }

    /// @notice Spec 13: record a signed recording's manifest hash. Only while its pass is valid,
    /// so a recording on record was made under a pass that was live at that moment.
    function recordRecording(uint256 passId, bytes32 manifestHash) external {
        if (msg.sender != recorder) revert OnlyRecorder();
        if (!summoningPass.isValid(passId)) revert PassNotValid();
        if (_recordingPass[manifestHash] != 0) revert AlreadyRecorded();
        _recordingPass[manifestHash] = passId + 1;
        (uint256 consentTokenId,,,,,,) = summoningPass.getPassDetails(passId);
        emit RecordingSigned(passId, consentTokenId, manifestHash);
    }

    /// @notice The pass a recording was made under
    function recordingPass(bytes32 manifestHash) external view returns (bool recorded, uint256 passId) {
        uint256 v = _recordingPass[manifestHash];
        return (v != 0, v == 0 ? 0 : v - 1);
    }
}
