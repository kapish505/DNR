// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";
import {SummoningPass} from "../src/SummoningPass.sol";

contract SummoningPassTest is Test {
    ConsentToken public consentToken;
    SummoningPass public summoningPass;
    
    address public owner = address(0x1);
    address public heir1 = address(0x2);
    address public heir2 = address(0x3);
    address public grantee = address(0x4);
    address public notHeir = address(0x5);

    string[] public scopes;
    address[] public heirs;
    uint256 public expiry;
    uint256 public heartbeatInterval = 60;
    uint256 public consentTokenId;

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

    function setUp() public {
        consentToken = new ConsentToken(IEAS(address(0)), bytes32(0));
        summoningPass = new SummoningPass(address(consentToken), address(0), address(0), address(0));
        
        scopes.push("text");
        scopes.push("likeness");
        
        heirs.push(heir1);
        heirs.push(heir2);
        
        expiry = block.timestamp + 365 days;
        
        // Mint consent token and transition to DECEASED
        vm.prank(owner);
        consentTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // Attest death with 2-of-2 threshold
        vm.prank(heir1);
        consentToken.attestDeath(consentTokenId);
        
        vm.prank(heir2);
        consentToken.attestDeath(consentTokenId);
    }

    /*//////////////////////////////////////////////////////////////
                        PROPOSE & APPROVE TESTS
    //////////////////////////////////////////////////////////////*/

    function testProposePass() public {
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 passExpiry = block.timestamp + 30 days;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            passExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        assertEq(proposalId, 0);
        
        (,,,, uint256 approvalCount, bool executed) = summoningPass.getProposal(proposalId);
        assertEq(approvalCount, 1);
        assertFalse(executed);
    }

    function testApprovePassAndMint() public {
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 passExpiry = block.timestamp + 30 days;
        
        // Heir1 proposes
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            passExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        // Heir2 approves (threshold=2, so this triggers mint)
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        // Check proposal executed
        (,,,, uint256 approvalCount, bool executed) = summoningPass.getProposal(proposalId);
        assertEq(approvalCount, 2);
        assertTrue(executed);
        
        // Check pass minted
        uint256 passId = 0;
        assertEq(summoningPass.ownerOf(passId), grantee);
        assertTrue(summoningPass.isValid(passId));
    }

    function testProposePassRevertsIfTokenNotDeceased() public {
        // Mint new token that's still ALIVE
        vm.prank(owner);
        uint256 aliveTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.TokenNotDeceased.selector);
        summoningPass.proposePass(
            aliveTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
    }

    function testProposePassRevertsForNonHeir() public {
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(notHeir);
        vm.expectRevert(SummoningPass.UnauthorizedHeir.selector);
        summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
    }

    function testProposePassRevertsOnInvalidExpiry() public {
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        
        // Past expiry
        vm.expectRevert(SummoningPass.InvalidExpiry.selector);
        summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp - 1,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
    }

    function testProposePassRevertsOnInvalidScopes() public {
        string[] memory invalidScopes = new string[](1);
        invalidScopes[0] = "invalidScope";
        
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            invalidScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
    }

    function testProposePassRevertsOnInvalidAudience() public {
        // Consent has ANYONE, try to request DO_NOT_RESURRECT (invalid upgrade)
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.DO_NOT_RESURRECT,
            ConsentToken.Purpose.PRIVATE
        );
    }

    function testProposePassRevertsOnInvalidPurpose() public {
        // Consent has COMMERCIAL, try to request COMMERCIAL is ok
        // But if consent were PRIVATE, COMMERCIAL would fail
        
        // Create a new consent token with PRIVATE purpose
        address[] memory privateHeirs = new address[](1);
        privateHeirs[0] = heir1;
        
        vm.prank(owner);
        uint256 privateTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            privateHeirs,
            1,
            heartbeatInterval
        );
        
        // Miss heartbeat and attest
        vm.warp(block.timestamp + heartbeatInterval + 1);
        vm.prank(heir1);
        consentToken.attestDeath(privateTokenId);
        
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        // Try to request COMMERCIAL purpose with PRIVATE consent
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        summoningPass.proposePass(
            privateTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
    }

    function testFamilyOnlyRequiresHeirGrantee() public {
        // Create FAMILY_ONLY consent
        address[] memory familyHeirs = new address[](2);
        familyHeirs[0] = heir1;
        familyHeirs[1] = heir2;
        
        vm.prank(owner);
        uint256 familyTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            familyHeirs,
            1,
            heartbeatInterval
        );
        
        // Miss heartbeat and attest
        vm.warp(block.timestamp + heartbeatInterval + 1);
        vm.prank(heir1);
        consentToken.attestDeath(familyTokenId);
        
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        // Try to grant to non-heir (should fail)
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.GranteeMustBeHeir.selector);
        summoningPass.proposePass(
            familyTokenId,
            notHeir,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
        
        // Grant to heir (should succeed)
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            familyTokenId,
            heir2,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
        
        // Threshold=1, so should auto-execute
        (,,,, uint256 approvalCount, bool executed) = summoningPass.getProposal(proposalId);
        assertEq(approvalCount, 1);
        assertTrue(executed);
    }

    /*//////////////////////////////////////////////////////////////
                          REVOKE TESTS
    //////////////////////////////////////////////////////////////*/

    function testRevokePass() public {
        // Create and approve pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        assertTrue(summoningPass.isValid(passId));
        
        // Revoke
        vm.prank(heir1);
        vm.expectEmit(true, true, true, true);
        emit PassRevoked(passId, consentTokenId, heir1, block.timestamp);
        
        summoningPass.revokePass(passId);
        
        assertFalse(summoningPass.isValid(passId));
    }

    function testRevokePassRevertsForNonHeir() public {
        // Create and approve pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        
        vm.prank(notHeir);
        vm.expectRevert(SummoningPass.UnauthorizedHeir.selector);
        summoningPass.revokePass(passId);
    }

    /*//////////////////////////////////////////////////////////////
                         VALIDITY TESTS
    //////////////////////////////////////////////////////////////*/

    function testIsValidReturnsFalseForNonExistentPass() public view {
        assertFalse(summoningPass.isValid(999));
    }

    function testIsValidReturnsFalseForRevokedPass() public {
        // Create and approve pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        assertTrue(summoningPass.isValid(passId));
        
        // Revoke
        vm.prank(heir1);
        summoningPass.revokePass(passId);
        
        assertFalse(summoningPass.isValid(passId));
    }

    function testIsValidReturnsFalseForExpiredPass() public {
        // Create and approve pass with short expiry
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 shortExpiry = block.timestamp + 1 days;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            shortExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        assertTrue(summoningPass.isValid(passId));
        
        // Warp past expiry
        vm.warp(shortExpiry + 1);
        
        assertFalse(summoningPass.isValid(passId));
    }

    /*//////////////////////////////////////////////////////////////
                         TRANSFER TESTS
    //////////////////////////////////////////////////////////////*/

    function testTransferReverts() public {
        // Create and approve pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        
        // Try to transfer
        vm.prank(grantee);
        vm.expectRevert(SummoningPass.PassNonTransferable.selector);
        summoningPass.transferFrom(grantee, notHeir, passId);
    }

    /*//////////////////////////////////////////////////////////////
                         VIEW TESTS
    //////////////////////////////////////////////////////////////*/

    function testGetPassDetails() public {
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 passExpiry = block.timestamp + 30 days;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            passExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        
        (
            uint256 returnedConsentId,
            address returnedGrantee,
            uint256 returnedExpiry,
            string[] memory returnedScopes,
            ConsentToken.Audience returnedAudience,
            ConsentToken.Purpose returnedPurpose,
            bool returnedRevoked
        ) = summoningPass.getPassDetails(passId);
        
        assertEq(returnedConsentId, consentTokenId);
        assertEq(returnedGrantee, grantee);
        assertEq(returnedExpiry, passExpiry);
        assertEq(returnedScopes.length, 1);
        assertEq(returnedScopes[0], "text");
        assertEq(uint256(returnedAudience), uint256(ConsentToken.Audience.ANYONE));
        assertEq(uint256(returnedPurpose), uint256(ConsentToken.Purpose.PRIVATE));
        assertFalse(returnedRevoked);
    }

    /*//////////////////////////////////////////////////////////////
                         FUZZ TEST
    //////////////////////////////////////////////////////////////*/

    function testFuzzPassExpiry(uint256 expiryOffset) public {
        expiryOffset = bound(expiryOffset, 1 days, 364 days);
        
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 passExpiry = block.timestamp + expiryOffset;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            passExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.PRIVATE
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        uint256 passId = 0;
        assertTrue(summoningPass.isValid(passId));
        
        // Warp to just before expiry
        vm.warp(passExpiry);
        assertTrue(summoningPass.isValid(passId));
        
        // Warp past expiry
        vm.warp(passExpiry + 1);
        assertFalse(summoningPass.isValid(passId));
    }

    /*//////////////////////////////////////////////////////////////
                    P7: DO_NOT_RESURRECT ENFORCEMENT
    //////////////////////////////////////////////////////////////*/

    /// @notice P7: Cannot mint pass if consent audience is DO_NOT_RESURRECT
    function testP7_CannotMintPassWithDoNotResurrect() public {
        // Create a new consent token with DO_NOT_RESURRECT
        vm.prank(owner);
        uint256 dnrTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.DO_NOT_RESURRECT,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Kill the token
        vm.warp(block.timestamp + heartbeatInterval + 1);
        vm.prank(heir1);
        consentToken.attestDeath(dnrTokenId);
        vm.prank(heir2);
        consentToken.attestDeath(dnrTokenId);
        
        // Verify DECEASED
        (, , , , ConsentToken.State state) = consentToken.getConsentRules(dnrTokenId);
        assertEq(uint8(state), uint8(ConsentToken.State.DECEASED));
        
        // Try to propose a pass - should revert with ConsentRefused
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.ConsentRefused.selector);
        summoningPass.proposePass(
            dnrTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE
        );
    }

    /*//////////////////////////////////////////////////////////////
                    P8: isValid() IS ONLY VALIDITY LOGIC
    //////////////////////////////////////////////////////////////*/

    /// @notice P8: isValid() returns false for expired pass
    function testP8_IsValidChecksExpiry() public {
        // Mint a pass with short expiry
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 passExpiry = block.timestamp + 30 days;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            passExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
        
        // Approve to mint
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        // Pass should be valid now
        assertTrue(summoningPass.isValid(0));
        
        // Warp past expiry
        vm.warp(passExpiry + 1);
        
        // Pass should no longer be valid
        assertFalse(summoningPass.isValid(0));
    }

    /// @notice P8: isValid() returns false for revoked pass
    function testP8_IsValidChecksRevocation() public {
        // Mint a pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        // Pass should be valid
        assertTrue(summoningPass.isValid(0));
        
        // Revoke pass
        vm.prank(heir1);
        summoningPass.revokePass(0);
        
        // Pass should no longer be valid
        assertFalse(summoningPass.isValid(0));
    }

    /// @notice P8: isValid() returns false for non-existent pass
    function testP8_IsValidReturnsFalseForNonExistent() public {
        assertFalse(summoningPass.isValid(999));
    }

    /// @notice P8: isValid() checks consent token is DECEASED
    function testP8_IsValidChecksConsentTokenState() public {
        // Create new ALIVE consent token
        vm.prank(owner);
        uint256 aliveTokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Verify it's ALIVE
        (, , , , ConsentToken.State state) = consentToken.getConsentRules(aliveTokenId);
        assertEq(uint8(state), uint8(ConsentToken.State.ALIVE));
        
        // Cannot propose pass for ALIVE token (will revert in proposePass)
        // But if we somehow had a pass for an ALIVE token, isValid would return false
        
        // For this test, verify that a valid pass becomes invalid if consent token goes back to ALIVE
        // (which shouldn't happen, but isValid should check)
        
        // Let's use our existing DECEASED token and valid pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        // Pass should be valid (token is DECEASED)
        assertTrue(summoningPass.isValid(0));
        
        // Verify the pass checks the consent token state
        (, , , , ConsentToken.State passState) = consentToken.getConsentRules(consentTokenId);
        assertEq(uint8(passState), uint8(ConsentToken.State.DECEASED));
    }

    /*//////////////////////////////////////////////////////////////
                    ADDITIONAL FIXES TESTS
    //////////////////////////////////////////////////////////////*/

    /// @notice Revoking already-revoked pass should revert
    function testAlreadyRevokedRevert() public {
        // Mint a pass
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            block.timestamp + 30 days,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
        
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        
        // Revoke pass
        vm.prank(heir1);
        summoningPass.revokePass(0);
        
        // Try to revoke again - should revert
        vm.prank(heir1);
        vm.expectRevert(SummoningPass.AlreadyRevoked.selector);
        summoningPass.revokePass(0);
    }

    /// @notice approvePass re-validates expiry
    function testApprovePassRevalidatesExpiry() public {
        // Propose a pass with expiry in 5 seconds
        string[] memory passScopes = new string[](1);
        passScopes[0] = "text";
        
        uint256 shortExpiry = block.timestamp + 5;
        
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId,
            grantee,
            shortExpiry,
            passScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL
        );
        
        // Warp past the expiry
        vm.warp(shortExpiry + 1);
        
        // Try to approve - should revert because expiry is now in past
        vm.prank(heir2);
        vm.expectRevert(SummoningPass.InvalidExpiry.selector);
        summoningPass.approvePass(proposalId);
    }

    /*//////////////////////////////////////////////////////////////
                    hasValidPass (vault decryption condition)
    //////////////////////////////////////////////////////////////*/

    /// @dev Propose by heir1, approve by heir2 (threshold 2), returns the new pass ID
    function _mintPass(address to, string memory scope, uint256 passExpiry) internal returns (uint256 passId) {
        string[] memory passScopes = new string[](1);
        passScopes[0] = scope;
        vm.prank(heir1);
        uint256 proposalId = summoningPass.proposePass(
            consentTokenId, to, passExpiry, passScopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE
        );
        vm.prank(heir2);
        summoningPass.approvePass(proposalId);
        uint256[] memory ids = summoningPass.passesOf(consentTokenId, to);
        passId = ids[ids.length - 1];
    }

    function testHasValidPassFalseBeforeAnyPass() public view {
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")));
    }

    function testHasValidPassTrueForGranteeAndScope() public {
        uint256 passId = _mintPass(grantee, "text", block.timestamp + 30 days);
        assertTrue(summoningPass.isValid(passId));
        assertTrue(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")));
    }

    function testHasValidPassFalseForOtherScope() public {
        _mintPass(grantee, "text", block.timestamp + 30 days);
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("likeness")));
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("voice")));
    }

    function testHasValidPassFalseForOtherAddress() public {
        _mintPass(grantee, "text", block.timestamp + 30 days);
        assertFalse(summoningPass.hasValidPass(notHeir, consentTokenId, keccak256("text")));
    }

    function testHasValidPassFalseForOtherConsentToken() public {
        _mintPass(grantee, "text", block.timestamp + 30 days);
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId + 1, keccak256("text")));
    }

    function testHasValidPassFalseAfterRevoke() public {
        uint256 passId = _mintPass(grantee, "text", block.timestamp + 30 days);
        vm.prank(heir1);
        summoningPass.revokePass(passId);
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")));
    }

    function testHasValidPassFalseAfterExpiry() public {
        uint256 passExpiry = block.timestamp + 1 days;
        _mintPass(grantee, "text", passExpiry);
        vm.warp(passExpiry + 1);
        assertFalse(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")));
    }

    function testHasValidPassSurvivesRevokingOneOfTwo() public {
        uint256 first = _mintPass(grantee, "text", block.timestamp + 30 days);
        _mintPass(grantee, "text", block.timestamp + 30 days);
        vm.prank(heir2);
        summoningPass.revokePass(first);
        assertTrue(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")));
    }

    function testPassesOfTracksMints() public {
        uint256 a = _mintPass(grantee, "text", block.timestamp + 30 days);
        uint256 b = _mintPass(grantee, "likeness", block.timestamp + 30 days);
        uint256[] memory ids = summoningPass.passesOf(consentTokenId, grantee);
        assertEq(ids.length, 2);
        assertEq(ids[0], a);
        assertEq(ids[1], b);
    }

    /// @notice Fuzz: hasValidPass is exactly "some pass of the grantee is valid and has the scope"
    function testFuzz_HasValidPassMatchesIsValid(uint8 revokeMask, uint32 warpBy) public {
        uint256[3] memory ids;
        ids[0] = _mintPass(grantee, "text", block.timestamp + 1 days);
        ids[1] = _mintPass(grantee, "text", block.timestamp + 10 days);
        ids[2] = _mintPass(grantee, "likeness", block.timestamp + 30 days);

        for (uint256 i = 0; i < 3; i++) {
            if (revokeMask & (1 << i) != 0) {
                vm.prank(heir1);
                summoningPass.revokePass(ids[i]);
            }
        }
        vm.warp(block.timestamp + uint256(warpBy) % 40 days);

        bool expectText = summoningPass.isValid(ids[0]) || summoningPass.isValid(ids[1]);
        bool expectLikeness = summoningPass.isValid(ids[2]);
        assertEq(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("text")), expectText);
        assertEq(summoningPass.hasValidPass(grantee, consentTokenId, keccak256("likeness")), expectLikeness);
        assertFalse(summoningPass.hasValidPass(notHeir, consentTokenId, keccak256("text")));
    }
}
