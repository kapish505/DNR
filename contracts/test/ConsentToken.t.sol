// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";

contract ConsentTokenTest is Test {
    ConsentToken public token;
    
    address public owner = address(0x1);
    address public heir1 = address(0x2);
    address public heir2 = address(0x3);
    address public heir3 = address(0x4);
    address public notHeir = address(0x5);

    string[] public scopes;
    address[] public heirs;
    uint256 public expiry;
    uint256 public heartbeatInterval = 60; // 60 seconds for demo

    event Locked(uint256 tokenId);
    event Unlocked(uint256 tokenId);
    event Heartbeat(uint256 indexed tokenId, uint256 timestamp, uint256 newEpoch);
    event DeathAttestation(uint256 indexed tokenId, address indexed heir, uint256 attestationCount, uint256 epoch);
    event StateChanged(uint256 indexed tokenId, ConsentToken.State newState);

    function setUp() public {
        token = new ConsentToken(IEAS(address(0)), bytes32(0));
        
        scopes.push("text");
        scopes.push("likeness");
        
        heirs.push(heir1);
        heirs.push(heir2);
        heirs.push(heir3);
        
        expiry = block.timestamp + 365 days;
    }

    /*//////////////////////////////////////////////////////////////
                            HELPER FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    function setupDefaultToken() internal returns (uint256) {
        vm.prank(owner);
        return token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2, // 2-of-3 threshold
            heartbeatInterval
        );
    }

    function killToken(uint256 tokenId) internal {
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // Attest with 2 heirs (threshold)
        vm.prank(heir1);
        token.attestDeath(tokenId);
        
        vm.prank(heir2);
        token.attestDeath(tokenId);
    }

    /*//////////////////////////////////////////////////////////////
                            MINT TESTS
    //////////////////////////////////////////////////////////////*/

    function testMint() public {
        vm.startPrank(owner);
        
        vm.expectEmit(true, false, false, false);
        emit Locked(0);
        
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2, // 2-of-3 threshold
            heartbeatInterval
        );
        
        assertEq(tokenId, 0);
        assertEq(token.ownerOf(tokenId), owner);
        assertTrue(token.locked(tokenId));
        
        vm.stopPrank();
    }

    function testMintRevertsOnEmptyScopes() public {
        vm.startPrank(owner);
        
        string[] memory emptyScopes;
        
        vm.expectRevert(ConsentToken.EmptyScopes.selector);
        token.mint(
            emptyScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.stopPrank();
    }

    function testMintRevertsOnInvalidExpiry() public {
        vm.startPrank(owner);
        
        vm.expectRevert(ConsentToken.InvalidExpiry.selector);
        token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp - 1, // Past expiry
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.stopPrank();
    }

    function testMintRevertsOnInvalidHeirThreshold() public {
        vm.startPrank(owner);
        
        // Threshold too high
        vm.expectRevert(ConsentToken.InvalidHeirThreshold.selector);
        token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            4, // 4-of-3 is invalid
            heartbeatInterval
        );
        
        // Threshold zero
        vm.expectRevert(ConsentToken.InvalidHeirThreshold.selector);
        token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            0,
            heartbeatInterval
        );
        
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
                          HEARTBEAT TESTS
    //////////////////////////////////////////////////////////////*/

    function testHeartbeat() public {
        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Fast forward
        vm.warp(block.timestamp + 30);
        
        vm.expectEmit(true, false, false, true);
        emit Heartbeat(tokenId, block.timestamp, 1); // epoch increments to 1
        
        token.heartbeat(tokenId);
        
        (uint256 lastHeartbeat, , , , ) = token.getHeartbeatConfig(tokenId);
        assertEq(lastHeartbeat, block.timestamp);
        
        vm.stopPrank();
    }

    function testHeartbeatRevertsForNonOwner() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.prank(notHeir);
        vm.expectRevert(ConsentToken.OnlyOwnerCanHeartbeat.selector);
        token.heartbeat(tokenId);
    }

    /*//////////////////////////////////////////////////////////////
                      DEATH ATTESTATION TESTS
    //////////////////////////////////////////////////////////////*/

    function testAttestDeath() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // First attestation
        vm.prank(heir1);
        vm.expectEmit(true, true, false, true);
        emit DeathAttestation(tokenId, heir1, 1, 0); // epoch 0
        token.attestDeath(tokenId);
        
        assertTrue(token.hasAttestedDeath(tokenId, heir1));
        (, , , , uint256 count) = token.getHeartbeatConfig(tokenId);
        assertEq(count, 1);
        
        // Token still ALIVE (threshold not reached)
        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint256(state), uint256(ConsentToken.State.ALIVE));
        assertTrue(token.locked(tokenId));
    }

    function testAttestDeathReachesThreshold() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2, // 2-of-3
            heartbeatInterval
        );
        
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // First attestation
        vm.prank(heir1);
        token.attestDeath(tokenId);
        
        // Second attestation (reaches threshold)
        vm.prank(heir2);
        vm.expectEmit(true, false, false, true);
        emit StateChanged(tokenId, ConsentToken.State.DECEASED);
        vm.expectEmit(true, false, false, false);
        emit Unlocked(tokenId);
        token.attestDeath(tokenId);
        
        // Check state changed
        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint256(state), uint256(ConsentToken.State.DECEASED));
        assertFalse(token.locked(tokenId));
    }

    function testAttestDeathRevertsForNonHeir() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        vm.prank(notHeir);
        vm.expectRevert(ConsentToken.UnauthorizedHeir.selector);
        token.attestDeath(tokenId);
    }

    function testAttestDeathRevertsIfHeartbeatNotMissed() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Heartbeat still valid
        vm.prank(heir1);
        vm.expectRevert(ConsentToken.HeartbeatNotMissed.selector);
        token.attestDeath(tokenId);
    }

    function testAttestDeathRevertsIfAlreadyAttested() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        vm.startPrank(heir1);
        token.attestDeath(tokenId);
        
        vm.expectRevert(ConsentToken.AlreadyAttestedByThisHeir.selector);
        token.attestDeath(tokenId);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
                        TRANSFER TESTS
    //////////////////////////////////////////////////////////////*/

    function testTransferRevertsWhileAlive() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.TokenLocked.selector);
        token.transferFrom(owner, address(0x999), tokenId);
    }

    function testTransferAllowedWhenDeceased() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        // Miss heartbeat and reach attestation threshold
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        vm.prank(heir1);
        token.attestDeath(tokenId);
        
        vm.prank(heir2);
        token.attestDeath(tokenId);
        
        // Token is unlocked but held by estate custody; the deceased owner can no longer move it
        assertFalse(token.locked(tokenId));
        assertEq(token.ownerOf(tokenId), token.ESTATE_CUSTODY());

        address newOwner = address(0x999);
        vm.prank(owner);
        vm.expectRevert();
        token.transferFrom(owner, newOwner, tokenId);
    }

    /*//////////////////////////////////////////////////////////////
                          VIEW TESTS
    //////////////////////////////////////////////////////////////*/

    function testGetConsentRules() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        (
            string[] memory returnedScopes,
            ConsentToken.Audience audience,
            ConsentToken.Purpose purpose,
            uint256 returnedExpiry,
            ConsentToken.State state
        ) = token.getConsentRules(tokenId);
        
        assertEq(returnedScopes.length, 2);
        assertEq(returnedScopes[0], "text");
        assertEq(returnedScopes[1], "likeness");
        assertEq(uint256(audience), uint256(ConsentToken.Audience.ANYONE));
        assertEq(uint256(purpose), uint256(ConsentToken.Purpose.COMMERCIAL));
        assertEq(returnedExpiry, expiry);
        assertEq(uint256(state), uint256(ConsentToken.State.ALIVE));
    }

    function testIsHeartbeatMissed() public {
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            heartbeatInterval
        );
        
        assertFalse(token.isHeartbeatMissed(tokenId));
        
        vm.warp(block.timestamp + heartbeatInterval + 1);
        assertTrue(token.isHeartbeatMissed(tokenId));
    }

    /*//////////////////////////////////////////////////////////////
                          FUZZ TESTS
    //////////////////////////////////////////////////////////////*/

    function testFuzzHeartbeatInterval(uint256 interval) public {
        vm.assume(interval >= 60 && interval < 365 days); // Must be >= 60
        
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            interval
        );
        
        (, uint256 storedInterval, , , ) = token.getHeartbeatConfig(tokenId);
        assertEq(storedInterval, interval);
        
        // Heartbeat should not be missed before interval
        vm.warp(block.timestamp + interval - 1);
        assertFalse(token.isHeartbeatMissed(tokenId));
        
        // Heartbeat should be missed after interval
        vm.warp(block.timestamp + 2);
        assertTrue(token.isHeartbeatMissed(tokenId));
    }

    function testFuzzHeirThreshold(uint8 numHeirs, uint8 threshold) public {
        vm.assume(numHeirs > 0 && numHeirs <= 10); // Max 10 heirs
        vm.assume(threshold > 0 && threshold <= numHeirs);
        
        address[] memory dynamicHeirs = new address[](numHeirs);
        for (uint8 i = 0; i < numHeirs; i++) {
            dynamicHeirs[i] = address(uint160(1000 + i));
        }
        
        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            dynamicHeirs,
            threshold,
            heartbeatInterval
        );
        
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // Attest with threshold-1 heirs (should not transition)
        for (uint8 i = 0; i < threshold - 1; i++) {
            vm.prank(dynamicHeirs[i]);
            token.attestDeath(tokenId);
        }
        
        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint256(state), uint256(ConsentToken.State.ALIVE));
        
        // One more attestation should trigger transition
        vm.prank(dynamicHeirs[threshold - 1]);
        token.attestDeath(tokenId);
        
        (, , , , state) = token.getConsentRules(tokenId);
        assertEq(uint256(state), uint256(ConsentToken.State.DECEASED));
    }

    /*//////////////////////////////////////////////////////////////
                    REGRESSION: STALE ATTESTATIONS
    //////////////////////////////////////////////////////////////*/

    /// @notice Regression test: heartbeat must invalidate prior attestations
    /// @dev Bug: attestations persist across heartbeats, allowing cumulative voting
    function testAttestationEpochs() public {
        // Setup: 2-of-2 threshold
        address[] memory twoHeirs = new address[](2);
        twoHeirs[0] = heir1;
        twoHeirs[1] = heir2;

        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            twoHeirs,
            2, // 2-of-2 threshold
            heartbeatInterval
        );

        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);

        // Heir1 attests
        vm.prank(heir1);
        token.attestDeath(tokenId);

        // Owner sends heartbeat (should invalidate heir1's attestation)
        vm.prank(owner);
        token.heartbeat(tokenId);

        // Miss heartbeat again
        vm.warp(block.timestamp + heartbeatInterval + 1);

        // Heir2 attests - token must still be ALIVE because heir1's vote was invalidated
        vm.prank(heir2);
        token.attestDeath(tokenId);

        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint256(state), uint256(ConsentToken.State.ALIVE), "Token should still be ALIVE after stale attestation");
    }

    /*//////////////////////////////////////////////////////////////
                        UPDATE FUNCTIONS TESTS
    //////////////////////////////////////////////////////////////*/

    function testUpdateRules() public {
        uint256 tokenId = setupDefaultToken();

        // New rules
        string[] memory newScopes = new string[](2);
        newScopes[0] = "text";
        newScopes[1] = "voice";
        
        vm.prank(owner);
        vm.expectEmit(true, false, false, false);
        emit ConsentToken.RulesUpdated(tokenId);
        token.updateRules(
            tokenId,
            newScopes,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            block.timestamp + 730 days
        );

        // Verify updated
        (
            string[] memory scopes,
            ConsentToken.Audience audience,
            ConsentToken.Purpose purpose,
            uint256 expiry,
            ConsentToken.State state
        ) = token.getConsentRules(tokenId);

        assertEq(scopes.length, 2);
        assertEq(scopes[0], "text");
        assertEq(scopes[1], "voice");
        assertTrue(audience == ConsentToken.Audience.ANYONE);
        assertTrue(purpose == ConsentToken.Purpose.COMMERCIAL);
        assertEq(expiry, block.timestamp + 730 days);
        assertTrue(state == ConsentToken.State.ALIVE);
    }

    function testUpdateRulesRevertsNonOwner() public {
        uint256 tokenId = setupDefaultToken();
        
        string[] memory newScopes = new string[](1);
        newScopes[0] = "text";
        
        vm.prank(heirs[0]);
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateRules(
            tokenId,
            newScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days
        );
    }

    function testUpdateRulesRevertsWhenDeceased() public {
        uint256 tokenId = setupDefaultToken();
        killToken(tokenId);

        string[] memory newScopes = new string[](1);
        newScopes[0] = "text";
        
        vm.prank(owner);
        // Token is in estate custody, so the former owner fails the ownership check
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateRules(
            tokenId,
            newScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days
        );
    }

    function testUpdateRulesRevertsEmptyScopes() public {
        uint256 tokenId = setupDefaultToken();
        
        string[] memory emptyScopes = new string[](0);
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.EmptyScopes.selector);
        token.updateRules(
            tokenId,
            emptyScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days
        );
    }

    function testUpdateRulesRevertsInvalidExpiry() public {
        uint256 tokenId = setupDefaultToken();
        
        string[] memory newScopes = new string[](1);
        newScopes[0] = "text";
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.InvalidExpiry.selector);
        token.updateRules(
            tokenId,
            newScopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp - 1 // Past expiry
        );
    }

    function testUpdateHeirs() public {
        uint256 tokenId = setupDefaultToken();

        // New heirs
        address[] memory newHeirs = new address[](2);
        newHeirs[0] = address(0x100);
        newHeirs[1] = address(0x101);
        
        vm.prank(owner);
        vm.expectEmit(true, false, false, false);
        emit ConsentToken.HeirsUpdated(tokenId);
        token.updateHeirs(tokenId, newHeirs, 1);

        // Verify updated
        (
            ,
            ,
            address[] memory heirsResult,
            uint256 threshold,
            uint256 attestationCount
        ) = token.getHeartbeatConfig(tokenId);

        assertEq(heirsResult.length, 2);
        assertEq(heirsResult[0], address(0x100));
        assertEq(heirsResult[1], address(0x101));
        assertEq(threshold, 1);
        assertEq(attestationCount, 0); // Reset on heir update

        // Old heir should not be able to attest
        vm.warp(block.timestamp + 61 seconds);
        vm.prank(heirs[0]);
        vm.expectRevert(ConsentToken.UnauthorizedHeir.selector);
        token.attestDeath(tokenId);

        // New heir should be able to attest
        vm.prank(newHeirs[0]);
        token.attestDeath(tokenId);
    }

    function testUpdateHeirsRevertsNonOwner() public {
        uint256 tokenId = setupDefaultToken();
        
        address[] memory newHeirs = new address[](1);
        newHeirs[0] = address(0x100);
        
        vm.prank(heirs[0]);
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateHeirs(tokenId, newHeirs, 1);
    }

    function testUpdateHeirsRevertsWhenDeceased() public {
        uint256 tokenId = setupDefaultToken();
        killToken(tokenId);

        address[] memory newHeirs = new address[](1);
        newHeirs[0] = address(0x100);
        
        vm.prank(owner);
        // Token is in estate custody, so the former owner fails the ownership check
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateHeirs(tokenId, newHeirs, 1);
    }

    function testUpdateHeirsRevertsInvalidThreshold() public {
        uint256 tokenId = setupDefaultToken();
        
        address[] memory newHeirs = new address[](2);
        newHeirs[0] = address(0x100);
        newHeirs[1] = address(0x101);
        
        // Zero threshold
        vm.prank(owner);
        vm.expectRevert(ConsentToken.InvalidHeirThreshold.selector);
        token.updateHeirs(tokenId, newHeirs, 0);

        // Threshold exceeds heir count
        vm.prank(owner);
        vm.expectRevert(ConsentToken.InvalidHeirThreshold.selector);
        token.updateHeirs(tokenId, newHeirs, 3);
    }

    function testUpdateHeirsRevertsTooManyHeirs() public {
        uint256 tokenId = setupDefaultToken();
        
        address[] memory tooManyHeirs = new address[](11);
        for (uint256 i = 0; i < 11; i++) {
            tooManyHeirs[i] = address(uint160(0x200 + i));
        }
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.TooManyHeirs.selector);
        token.updateHeirs(tokenId, tooManyHeirs, 6);
    }

    function testUpdateHeirsRevertsDuplicateHeirs() public {
        uint256 tokenId = setupDefaultToken();
        
        address[] memory duplicateHeirs = new address[](3);
        duplicateHeirs[0] = address(0x100);
        duplicateHeirs[1] = address(0x101);
        duplicateHeirs[2] = address(0x100); // Duplicate
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.InvalidHeir.selector);
        token.updateHeirs(tokenId, duplicateHeirs, 2);
    }

    function testUpdateHeirsRevertsOwnerInHeirs() public {
        uint256 tokenId = setupDefaultToken();
        
        address[] memory heirsWithOwner = new address[](2);
        heirsWithOwner[0] = address(0x100);
        heirsWithOwner[1] = owner; // Owner cannot be heir
        
        vm.prank(owner);
        vm.expectRevert(ConsentToken.InvalidHeir.selector);
        token.updateHeirs(tokenId, heirsWithOwner, 1);
    }

    /*//////////////////////////////////////////////////////////////
                    DO_NOT_RESURRECT TESTS
    //////////////////////////////////////////////////////////////*/

    function testMintWithDoNotResurrect() public {
        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.prank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.DO_NOT_RESURRECT,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            60 seconds
        );

        // Verify minted with DO_NOT_RESURRECT
        (
            ,
            ConsentToken.Audience audience,
            ,
            ,
        ) = token.getConsentRules(tokenId);

        assertTrue(audience == ConsentToken.Audience.DO_NOT_RESURRECT);
    }

    function testUpdateRulesToDoNotResurrect() public {
        uint256 tokenId = setupDefaultToken();

        string[] memory newScopes = new string[](1);
        newScopes[0] = "text";
        
        vm.prank(owner);
        token.updateRules(
            tokenId,
            newScopes,
            ConsentToken.Audience.DO_NOT_RESURRECT,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days
        );

        // Verify updated
        (
            ,
            ConsentToken.Audience audience,
            ,
            ,
        ) = token.getConsentRules(tokenId);

        assertTrue(audience == ConsentToken.Audience.DO_NOT_RESURRECT);
    }

    /*//////////////////////////////////////////////////////////////
                        EDGE CASE TESTS
    //////////////////////////////////////////////////////////////*/

    function testAttestationCountResetOnUpdateHeirs() public {
        uint256 tokenId = setupDefaultToken();

        // Miss heartbeat and get one attestation
        vm.warp(block.timestamp + 61 seconds);
        vm.prank(heirs[0]);
        token.attestDeath(tokenId);

        (,,,, uint256 countBefore) = token.getHeartbeatConfig(tokenId);
        assertEq(countBefore, 1);

        // Send heartbeat to return to ALIVE
        vm.prank(owner);
        token.heartbeat(tokenId);

        // Update heirs
        address[] memory newHeirs = new address[](1);
        newHeirs[0] = address(0x100);
        
        vm.prank(owner);
        token.updateHeirs(tokenId, newHeirs, 1);

        (,,,, uint256 countAfter) = token.getHeartbeatConfig(tokenId);
        assertEq(countAfter, 0, "Attestation count should reset");
    }

    function testIsHeartbeatMissedBoundary() public {
        uint256 tokenId = setupDefaultToken();

        // Exactly at interval boundary
        vm.warp(block.timestamp + 60 seconds);
        assertFalse(token.isHeartbeatMissed(tokenId), "At exact interval should not be missed");

        // One second after interval
        vm.warp(block.timestamp + 1 seconds);
        assertTrue(token.isHeartbeatMissed(tokenId), "One second after should be missed");
    }

    function testMultipleRuleUpdates() public {
        uint256 tokenId = setupDefaultToken();

        // First update
        string[] memory scopes1 = new string[](1);
        scopes1[0] = "text";
        
        vm.prank(owner);
        token.updateRules(
            tokenId,
            scopes1,
            ConsentToken.Audience.ANYONE,
            ConsentToken.Purpose.COMMERCIAL,
            block.timestamp + 500 days
        );

        // Second update
        string[] memory scopes2 = new string[](2);
        scopes2[0] = "voice";
        scopes2[1] = "likeness";
        
        vm.prank(owner);
        token.updateRules(
            tokenId,
            scopes2,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 600 days
        );

        // Verify final state
        (
            string[] memory finalScopes,
            ConsentToken.Audience finalAudience,
            ConsentToken.Purpose finalPurpose,
            ,
        ) = token.getConsentRules(tokenId);

        assertEq(finalScopes.length, 2);
        assertEq(finalScopes[0], "voice");
        assertEq(finalScopes[1], "likeness");
        assertTrue(finalAudience == ConsentToken.Audience.FAMILY_ONLY);
        assertTrue(finalPurpose == ConsentToken.Purpose.PRIVATE);
    }


    /*//////////////////////////////////////////////////////////////
                    P9: HEIR GROUP EXCLUSIVE CONTROL
    //////////////////////////////////////////////////////////////*/

    /// @notice P9: After DECEASED, only heirs have control, owner has none
    function testP9_HeirGroupExclusiveControlAfterDeath() public {
        uint256 tokenId = setupDefaultToken();
        
        // Kill token
        killToken(tokenId);
        
        // Verify state is DECEASED
        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint8(state), uint8(ConsentToken.State.DECEASED));
        
        // Verify token transferred to estate custody
        assertEq(token.ownerOf(tokenId), token.ESTATE_CUSTODY());
        assertFalse(token.ownerOf(tokenId) == owner);
        
        // Owner cannot heartbeat anymore
        vm.prank(owner);
        vm.expectRevert(ConsentToken.OnlyOwnerCanHeartbeat.selector);
        token.heartbeat(tokenId);
        
        // Owner cannot update rules
        vm.prank(owner);
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateRules(tokenId, scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.COMMERCIAL, expiry);
        
        // Owner cannot update heirs
        vm.prank(owner);
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        token.updateHeirs(tokenId, heirs, 2);
        
        // Heirs still recognized as heirs
        assertTrue(token.isHeir(tokenId, heir1));
        assertTrue(token.isHeir(tokenId, heir2));
        assertTrue(token.isHeir(tokenId, heir3));
    }

    /// @notice P9: Token transfers to ESTATE_CUSTODY on transition to DECEASED
    function testP9_EstateCustodyTransferOnDeath() public {
        uint256 tokenId = setupDefaultToken();
        
        // Verify owner owns token initially
        assertEq(token.ownerOf(tokenId), owner);
        
        // Miss heartbeat
        vm.warp(block.timestamp + heartbeatInterval + 1);
        
        // First attestation
        vm.prank(heir1);
        token.attestDeath(tokenId);
        assertEq(token.ownerOf(tokenId), owner); // Still owned by owner
        
        // Second attestation (reaches threshold)
        vm.prank(heir2);
        token.attestDeath(tokenId);
        
        // Verify token now owned by ESTATE_CUSTODY
        assertEq(token.ownerOf(tokenId), token.ESTATE_CUSTODY());
    }
}
