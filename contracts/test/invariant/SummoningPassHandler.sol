// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/SummoningPass.sol";
import "../../src/ConsentToken.sol";

/**
 * @title SummoningPassHandler
 * @notice Simplified handler for SummoningPass invariant testing
 * Tracks ghost variables for P3 and P4 properties
 */
contract SummoningPassHandler is Test {
    SummoningPass public pass;
    ConsentToken public consent;
    
    address public owner;
    address[] public heirs;
    
    // Ghost variables (simplified to avoid stack too deep)
    mapping(uint256 => bool) public ghost_everRevoked;
    mapping(uint256 => uint256) public ghost_passExpiry;
    
    // Minted passes (real pass IDs, read from PassMinted)
    uint256[] public allPassIds;
    uint256 public numPasses;

    // Proposals awaiting approval; pass IDs are assigned only when a proposal executes
    uint256[] public allProposalIds;
    mapping(uint256 => uint256) public proposalExpiry;
    
    constructor(SummoningPass _pass, ConsentToken _consent) {
        pass = _pass;
        consent = _consent;
    }
    
    function initialize(address _owner, address[] memory _heirs, uint256) external {
        owner = _owner;
        heirs = _heirs;
    }
    
    /**
     * Propose a summoning pass (only callable by heir)
     */
    function proposePass(
        uint256 _heirIndex,
        uint256 _tokenId,
        uint256 _granteeIndex,
        uint256 _expiryOffset
    ) external {
        // Bound inputs
        _heirIndex = bound(_heirIndex, 0, heirs.length > 0 ? heirs.length - 1 : 0);
        if (heirs.length == 0) return;
        
        address heir = heirs[_heirIndex];
        
        // Get consent rules
        try consent.getConsentRules(_tokenId) returns (
            string[] memory consentScopes,
            ConsentToken.Audience,
            ConsentToken.Purpose,
            uint256 consentExpiry,
            ConsentToken.State state
        ) {
            if (state != ConsentToken.State.DECEASED) return;
            if (consentScopes.length == 0) return;
            
            // Use all consent scopes
            string[] memory scopes = consentScopes;
            
            // Bound expiry to consent expiry
            uint256 expiry = bound(
                block.timestamp + _expiryOffset,
                block.timestamp + 1 days,
                consentExpiry
            );
            
            address grantee = heirs[bound(_granteeIndex, 0, heirs.length - 1)];
            
            vm.recordLogs();
            vm.prank(heir);
            try pass.proposePass(
                _tokenId,
                grantee,
                expiry,
                scopes,
                ConsentToken.Audience.FAMILY_ONLY,
                ConsentToken.Purpose.PRIVATE
            ) returns (uint256 proposalId) {
                allProposalIds.push(proposalId);
                proposalExpiry[proposalId] = expiry;
                _recordMints();
            } catch {}
        } catch {}
    }
    
    function approvePass(uint256 _heirIndex, uint256 _proposalIdIndex) external {
        if (allProposalIds.length == 0) return;
        _heirIndex = bound(_heirIndex, 0, heirs.length > 0 ? heirs.length - 1 : 0);
        if (heirs.length == 0) return;

        _proposalIdIndex = bound(_proposalIdIndex, 0, allProposalIds.length - 1);
        uint256 proposalId = allProposalIds[_proposalIdIndex];

        address heir = heirs[_heirIndex];

        vm.recordLogs();
        vm.prank(heir);
        try pass.approvePass(proposalId) {
            _recordMints();
        } catch {}
    }

    /// @dev Record every PassMinted(passId, proposalId, ...) emitted by the last call
    function _recordMints() internal {
        Vm.Log[] memory logs = vm.getRecordedLogs();
        bytes32 mintedTopic = keccak256(
            "PassMinted(uint256,uint256,uint256,address,uint256,string[],uint8,uint8)"
        );
        for (uint256 i = 0; i < logs.length; i++) {
            if (logs[i].emitter != address(pass) || logs[i].topics[0] != mintedTopic) continue;
            uint256 passId = uint256(logs[i].topics[1]);
            uint256 proposalId = uint256(logs[i].topics[2]);
            ghost_passExpiry[passId] = proposalExpiry[proposalId];
            allPassIds.push(passId);
            numPasses++;
        }
    }
    
    function revokePass(uint256 _heirIndex, uint256 _passIdIndex) external {
        if (numPasses == 0) return;
        _heirIndex = bound(_heirIndex, 0, heirs.length > 0 ? heirs.length - 1 : 0);
        if (heirs.length == 0) return;
        
        _passIdIndex = bound(_passIdIndex, 0, numPasses - 1);
        uint256 passId = allPassIds[_passIdIndex];
        
        address heir = heirs[_heirIndex];
        
        try pass.getPassDetails(passId) returns (
            uint256,
            address,
            uint256,
            string[] memory,
            ConsentToken.Audience,
            ConsentToken.Purpose,
            bool revoked
        ) {
            if (revoked) return;
            
            vm.prank(heir);
            try pass.revokePass(passId) {
                ghost_everRevoked[passId] = true;
            } catch {}
        } catch {}
    }
    
    function warpTime(uint256 _offset) external {
        _offset = bound(_offset, 1 hours, 30 days);
        vm.warp(block.timestamp + _offset);
    }
}
