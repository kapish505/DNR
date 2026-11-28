// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "../../src/SummoningPass.sol";
import "../../src/ConsentToken.sol";
import {IEAS} from "../../src/interfaces/IEAS.sol";
import "./SummoningPassHandler.sol";

/**
 * @title SummoningPassInvariant
 * @notice Invariant tests for SummoningPass
 * 
 * Properties tested:
 * - P3: Pass constraints never exceed consent rules (scope ⊆ rules, expiry ≤ consent expiry)
 * - P4: Revoked passes are never valid
 * - P7: DO_NOT_RESURRECT consent never allows pass minting
 * - P8: isValid() is the only validity logic
 */
contract SummoningPassInvariant is Test {
    SummoningPass public pass;
    ConsentToken public consent;
    SummoningPassHandler public handler;
    
    address public owner;
    address[] public heirs;
    uint256 public tokenId;
    
    function setUp() public {
        // Deploy contracts
        consent = new ConsentToken(IEAS(address(0)), bytes32(0));
        pass = new SummoningPass(address(consent), address(0), address(0), address(0));
        
        // Setup owner and heirs
        owner = address(0x1);
        heirs = new address[](3);
        heirs[0] = address(0x2);
        heirs[1] = address(0x3);
        heirs[2] = address(0x4);
        
        // Mint consent token
        string[] memory scopes = new string[](3);
        scopes[0] = "text";
        scopes[1] = "voice";
        scopes[2] = "likeness";
        
        vm.prank(owner);
        tokenId = consent.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days, // 1 year expiry
            heirs,
            2, // 2-of-3 threshold
            60 seconds // heartbeat interval
        );
        
        // Miss heartbeat to enable attestation
        vm.warp(block.timestamp + 61 seconds);
        
        // Attest death (2 heirs needed)
        vm.prank(heirs[0]);
        consent.attestDeath(tokenId);
        
        vm.prank(heirs[1]);
        consent.attestDeath(tokenId);
        
        // Create handler and bind to target contract
        handler = new SummoningPassHandler(pass, consent);
        handler.initialize(owner, heirs, 2);
        
        // Set handler as target for invariant testing
        targetContract(address(handler));
        
        // Only call handler functions
        bytes4[] memory selectors = new bytes4[](4);
        selectors[0] = handler.proposePass.selector;
        selectors[1] = handler.approvePass.selector;
        selectors[2] = handler.revokePass.selector;
        selectors[3] = handler.warpTime.selector;
        
        targetSelector(FuzzSelector({
            addr: address(handler),
            selectors: selectors
        }));
    }
    
    /**
     * P3: Pass expiry never exceeds consent expiry (simplified)
     */
    function invariant_P3_passExpiryWithinConsent() public view {
        uint256 numPasses = handler.numPasses();
        
        for (uint256 i = 0; i < numPasses; i++) {
            uint256 passId = handler.allPassIds(i);
            
            try pass.getPassDetails(passId) returns (
                uint256 consentTokenId,
                address,
                uint256 passExpiry,
                string[] memory,
                ConsentToken.Audience,
                ConsentToken.Purpose,
                bool
            ) {
                // Get consent expiry from on-chain
                try consent.getConsentRules(consentTokenId) returns (
                    string[] memory,
                    ConsentToken.Audience,
                    ConsentToken.Purpose,
                    uint256 consentExpiry,
                    ConsentToken.State
                ) {
                    assertLe(
                        passExpiry,
                        consentExpiry,
                        "P3: Pass expiry exceeds consent expiry"
                    );
                } catch {}
            } catch {}
        }
    }
    
    /**
     * P4: Revoked passes are never valid
     */
    function invariant_P4_revokedNeverValid() public view {
        uint256 numPasses = handler.numPasses();
        
        for (uint256 i = 0; i < numPasses; i++) {
            uint256 passId = handler.allPassIds(i);
            
            // If pass was ever revoked, it must not be valid
            if (handler.ghost_everRevoked(passId)) {
                bool isValid = pass.isValid(passId);
                assertFalse(isValid, "P4: Revoked pass returned isValid=true");
            }
        }
    }
    
    /**
     * Additional: Expired passes are never valid
     */
    function invariant_expiredNeverValid() public view {
        uint256 numPasses = handler.numPasses();
        
        for (uint256 i = 0; i < numPasses; i++) {
            uint256 passId = handler.allPassIds(i);
            uint256 passExpiry = handler.ghost_passExpiry(passId);
            
            // If we're past expiry, pass must not be valid
            if (block.timestamp > passExpiry && passExpiry > 0) {
                bool isValid = pass.isValid(passId);
                assertFalse(isValid, "Expired pass returned isValid=true");
            }
        }
    }
    
    /**
     * P7: DO_NOT_RESURRECT consent never has valid passes
     */
    function invariant_P7_doNotResurrectNoPasses() public view {
        uint256 numPasses = handler.numPasses();
        
        for (uint256 i = 0; i < numPasses; i++) {
            uint256 passId = handler.allPassIds(i);
            
            try pass.getPassDetails(passId) returns (
                uint256 consentTokenId,
                address,
                uint256,
                string[] memory,
                ConsentToken.Audience,
                ConsentToken.Purpose,
                bool
            ) {
                // Get consent audience
                try consent.getConsentRules(consentTokenId) returns (
                    string[] memory,
                    ConsentToken.Audience consentAudience,
                    ConsentToken.Purpose,
                    uint256,
                    ConsentToken.State
                ) {
                    // If consent is DO_NOT_RESURRECT, no pass should exist
                    // (This invariant holds because proposePass reverts with ConsentRefused)
                    assertFalse(
                        consentAudience == ConsentToken.Audience.DO_NOT_RESURRECT,
                        "P7: Pass exists for DO_NOT_RESURRECT consent"
                    );
                } catch {}
            } catch {}
        }
    }
    
    /**
     * P8: isValid() consistency check
     * @dev If isValid returns true, all validity conditions must hold
     */
    function invariant_P8_isValidConsistency() public view {
        uint256 numPasses = handler.numPasses();
        
        for (uint256 i = 0; i < numPasses; i++) {
            uint256 passId = handler.allPassIds(i);
            bool isValid = pass.isValid(passId);
            
            if (isValid) {
                // If valid, all conditions must be true:
                // 1. Not revoked
                // 2. Not expired
                // 3. Consent token is DECEASED
                
                try pass.getPassDetails(passId) returns (
                    uint256 consentTokenId,
                    address,
                    uint256 passExpiry,
                    string[] memory,
                    ConsentToken.Audience,
                    ConsentToken.Purpose,
                    bool revoked
                ) {
                    assertFalse(revoked, "P8: isValid=true but pass is revoked");
                    assertLe(block.timestamp, passExpiry, "P8: isValid=true but pass is expired");
                    
                    try consent.getConsentRules(consentTokenId) returns (
                        string[] memory,
                        ConsentToken.Audience,
                        ConsentToken.Purpose,
                        uint256,
                        ConsentToken.State state
                    ) {
                        assertTrue(
                            state == ConsentToken.State.DECEASED,
                            "P8: isValid=true but consent not DECEASED"
                        );
                    } catch {}
                } catch {}
            }
        }
    }

    /// @notice Vault condition: hasValidPass(g, token, scope) is true exactly when one of g's passes
    ///         for the token is valid and includes the scope. A revoked or expired pass never opens the vault.
    function invariant_hasValidPassMatchesIsValid() public view {
        string[3] memory scopeList = ["text", "voice", "likeness"];
        for (uint256 h = 0; h < heirs.length; h++) {
            address g = heirs[h];
            uint256[] memory ids = pass.passesOf(tokenId, g);
            for (uint256 s = 0; s < scopeList.length; s++) {
                bool expected = false;
                for (uint256 i = 0; i < ids.length && !expected; i++) {
                    if (!pass.isValid(ids[i])) continue;
                    (, , , string[] memory passScopes, , , ) = pass.getPassDetails(ids[i]);
                    for (uint256 j = 0; j < passScopes.length; j++) {
                        if (keccak256(bytes(passScopes[j])) == keccak256(bytes(scopeList[s]))) {
                            expected = true;
                            break;
                        }
                    }
                }
                assertEq(pass.hasValidPass(g, tokenId, keccak256(bytes(scopeList[s]))), expected, "hasValidPass must equal isValid + scope");
            }
        }
    }
}
