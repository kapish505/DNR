// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../../src/ConsentToken.sol";
import {IEAS} from "../../src/interfaces/IEAS.sol";
import {SummoningPass} from "../../src/SummoningPass.sol";

/// @title SummoningPassFuzz
/// @notice Fuzz tests for SummoningPass scope subsets, expiry, validity
contract SummoningPassFuzz is Test {
    ConsentToken public consentToken;
    SummoningPass public summoningPass;

    address public owner = address(0x1);
    address public heir1 = address(0x10);
    address public heir2 = address(0x11);
    address[] public heirs;
    uint256 public consentTokenId;

    function setUp() public {
        consentToken = new ConsentToken(IEAS(address(0)), bytes32(0));
        summoningPass = new SummoningPass(address(consentToken), address(0), address(0), address(0));

        heirs.push(heir1);
        heirs.push(heir2);

        // Mint consent token with threshold=1 for easy testing
        string[] memory scopes = new string[](3);
        scopes[0] = "voice";
        scopes[1] = "text";
        scopes[2] = "likeness";

        vm.startPrank(owner);
        consentTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            block.timestamp + 365 days,
            heirs,
            1, // threshold=1 for easy testing
            60
        );
        vm.stopPrank();

        // Transition to DECEASED
        vm.warp(block.timestamp + 61);
        vm.prank(heir1);
        consentToken.attestDeath(consentTokenId);
    }

    /// @notice Fuzz test: pass expiry within consent expiry
    /// @dev Pass expiry must be <= consent expiry
    function testFuzz_PassExpiryBounds(uint256 passExpiryDelta) public {
        (, , , uint256 consentExpiry, ) = consentToken.getConsentRules(consentTokenId);
        uint256 maxDelta = consentExpiry - block.timestamp;

        vm.assume(passExpiryDelta > 0 && passExpiryDelta <= maxDelta);

        string[] memory requestedScopes = new string[](1);
        requestedScopes[0] = "text";

        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            address(0x999),
            block.timestamp + passExpiryDelta,
            requestedScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );

        // With threshold=1, pass ID equals proposal ID
        uint256 passId = proposalId;
        (,, uint256 expiry,,,, ) = summoningPass.getPassDetails(passId);
        assertEq(expiry, block.timestamp + passExpiryDelta);
        assertTrue(summoningPass.isValid(passId));
    }

    /// @notice Fuzz test: scope subset validity
    /// @dev Requested scopes must be subset of consent scopes
    function testFuzz_ScopeSubset(uint8 scopeMask) public {
        vm.assume(scopeMask > 0 && scopeMask < 8); // 3 scopes: 2^3 - 1 = 7

        // Build requested scopes based on mask
        string[] memory requestedScopes = new string[](0);
        uint256 count = 0;

        if (scopeMask & 1 != 0) count++;
        if (scopeMask & 2 != 0) count++;
        if (scopeMask & 4 != 0) count++;

        requestedScopes = new string[](count);
        uint256 idx = 0;

        if (scopeMask & 1 != 0) {
            requestedScopes[idx++] = "voice";
        }
        if (scopeMask & 2 != 0) {
            requestedScopes[idx++] = "text";
        }
        if (scopeMask & 4 != 0) {
            requestedScopes[idx++] = "likeness";
        }

        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            address(0x999),
            block.timestamp + 7 days,
            requestedScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );

        uint256 passId = proposalId;
        (,,,string[] memory storedScopes,,,) = summoningPass.getPassDetails(passId);
        assertEq(storedScopes.length, requestedScopes.length);
    }

    /// @notice Fuzz test: audience restriction including DO_NOT_RESURRECT
    /// @dev FAMILY_ONLY (0) <= ANYONE (1), DO_NOT_RESURRECT (2) blocked entirely
    function testFuzz_AudienceRestriction(uint8 consentAud, uint8 requestedAud) public {
        // Bound inputs to valid audience values (0, 1, 2)
        consentAud = uint8(bound(consentAud, 0, 2));
        requestedAud = uint8(bound(requestedAud, 0, 2));
        
        // Create consent token with fuzzed audience
        string[] memory scopes = new string[](1);
        scopes[0] = "text";
        
        vm.prank(owner);
        uint256 tokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience(consentAud),
            ConsentToken.Purpose.COMMERCIAL,
            block.timestamp + 365 days,
            heirs,
            1,
            60
        );
        
        // Transition to DECEASED
        vm.warp(block.timestamp + 61);
        vm.prank(heir1);
        consentToken.attestDeath(tokenId);
        
        // Attempt to propose pass
        string[] memory requestedScopes = new string[](1);
        requestedScopes[0] = "text";
        
        // P7: DO_NOT_RESURRECT (2) should always revert
        if (consentAud == 2) {
            vm.prank(heir1);
            vm.expectRevert(SummoningPass.ConsentRefused.selector);
            summoningPass.proposePass(
                tokenId,
                address(0x999),
                block.timestamp + 7 days,
                requestedScopes,
                ConsentToken.Audience(requestedAud),
                ConsentToken.Purpose.PRIVATE
            );
        } else {
            // Allow-table logic:
            // consentAud = FAMILY_ONLY (0) -> only requestedAud = 0 allowed
            // consentAud = ANYONE (1) -> requestedAud = 0 or 1 allowed
            
            bool shouldSucceed = false;
            if (consentAud == 0 && requestedAud == 0) shouldSucceed = true;
            if (consentAud == 1 && (requestedAud == 0 || requestedAud == 1)) shouldSucceed = true;
            
            if (shouldSucceed) {
                vm.prank(heir1);
                uint256 proposalId = summoningPass.proposePass(
                    tokenId,
                    heir1, // Use heir as grantee for FAMILY_ONLY
                    block.timestamp + 7 days,
                    requestedScopes,
                    ConsentToken.Audience(requestedAud),
                    ConsentToken.Purpose.PRIVATE
                );
                
                uint256 passId = proposalId;
                assertTrue(summoningPass.isValid(passId));
            } else {
                vm.prank(heir1);
                vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
                summoningPass.proposePass(
                    tokenId,
                    heir1,
                    block.timestamp + 7 days,
                    requestedScopes,
                    ConsentToken.Audience(requestedAud),
                    ConsentToken.Purpose.PRIVATE
                );
            }
        }
    }

    /// @notice Fuzz test: purpose restriction
    /// @dev PRIVATE (0) <= COMMERCIAL (1)
    function testFuzz_PurposeRestriction(uint8 requestedPurpose) public {
        vm.assume(requestedPurpose <= 1);

        string[] memory requestedScopes = new string[](1);
        requestedScopes[0] = "text";

        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            address(0x999),
            block.timestamp + 7 days,
            requestedScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose(requestedPurpose)
        );

        uint256 passId = proposalId;
        assertTrue(summoningPass.isValid(passId));
    }

    /// @notice Fuzz test: revocation timing
    /// @dev Pass can be revoked at any time before or after expiry
    function testFuzz_RevocationTiming(uint256 revokeAfter) public {
        vm.assume(revokeAfter > 0 && revokeAfter <= 14 days);

        string[] memory requestedScopes = new string[](1);
        requestedScopes[0] = "text";

        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            address(0x999),
            block.timestamp + 7 days,
            requestedScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );

        uint256 passId = proposalId;
        vm.warp(block.timestamp + revokeAfter);

        vm.prank(heir1);
        summoningPass.revokePass(passId);

        assertFalse(summoningPass.isValid(passId));
    }

    /// @notice Fuzz test: grantee binding
    /// @dev Pass owner must equal grantee
    function testFuzz_GranteeBinding(address grantee) public {
        vm.assume(grantee != address(0));
        vm.assume(grantee.code.length == 0); // Not a contract

        string[] memory requestedScopes = new string[](1);
        requestedScopes[0] = "text";

        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 7 days,
            requestedScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );

        uint256 passId = proposalId;
        assertEq(summoningPass.ownerOf(passId), grantee);

        (,address storedGrantee,,,,, ) = summoningPass.getPassDetails(passId);
        assertEq(storedGrantee, grantee);
    }
}
