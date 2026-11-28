// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../../src/ConsentToken.sol";
import {IEAS} from "../../src/interfaces/IEAS.sol";

/// @title ConsentTokenFuzz
/// @notice Fuzz tests for ConsentToken scope subsets, audience, purpose, expiry bounds
contract ConsentTokenFuzz is Test {
    ConsentToken public token;

    address public owner = address(0x1);
    address[] public heirs;

    function setUp() public {
        token = new ConsentToken(IEAS(address(0)), bytes32(0));

        heirs.push(address(0x10));
        heirs.push(address(0x11));
        heirs.push(address(0x12));
    }

    /// @notice Fuzz test: scope count
    /// @dev Test that any non-zero scope count is accepted
    function testFuzz_ScopeCount(uint8 scopeCount) public {
        vm.assume(scopeCount > 0 && scopeCount <= 20);

        string[] memory scopes = new string[](scopeCount);
        for (uint256 i = 0; i < scopeCount; i++) {
            scopes[i] = string(abi.encodePacked("scope", vm.toString(i)));
        }

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            60
        );

        (string[] memory retrievedScopes, , , , ) = token.getConsentRules(tokenId);
        assertEq(retrievedScopes.length, scopeCount);
        vm.stopPrank();
    }

    /// @notice Fuzz test: audience values
    /// @dev Test both FAMILY_ONLY (0) and ANYONE (1)
    function testFuzz_Audience(uint8 audienceValue) public {
        vm.assume(audienceValue <= 1);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience(audienceValue),
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            60
        );

        (, ConsentToken.Audience audience, , , ) = token.getConsentRules(tokenId);
        assertEq(uint8(audience), audienceValue);
        vm.stopPrank();
    }

    /// @notice Fuzz test: purpose values
    /// @dev Test both PRIVATE (0) and COMMERCIAL (1)
    function testFuzz_Purpose(uint8 purposeValue) public {
        vm.assume(purposeValue <= 1);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose(purposeValue),
            block.timestamp + 365 days,
            heirs,
            2,
            60
        );

        (, , ConsentToken.Purpose purpose, , ) = token.getConsentRules(tokenId);
        assertEq(uint8(purpose), purposeValue);
        vm.stopPrank();
    }

    /// @notice Fuzz test: expiry bounds
    /// @dev Test that expiry must be in the future
    function testFuzz_ExpiryBounds(uint256 expiryDelta) public {
        vm.assume(expiryDelta > 0 && expiryDelta <= 10 * 365 days);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        uint256 expiry = block.timestamp + expiryDelta;

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            expiry,
            heirs,
            2,
            60
        );

        (, , , uint256 retrievedExpiry, ) = token.getConsentRules(tokenId);
        assertEq(retrievedExpiry, expiry);
        vm.stopPrank();
    }

    /// @notice Fuzz test: heir threshold
    /// @dev Test that threshold must be 1 <= M <= N
    function testFuzz_HeirThreshold(uint8 heirCount, uint8 threshold) public {
        vm.assume(heirCount > 0 && heirCount <= 10);
        vm.assume(threshold > 0 && threshold <= heirCount);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        address[] memory fuzzHeirs = new address[](heirCount);
        for (uint256 i = 0; i < heirCount; i++) {
            fuzzHeirs[i] = address(uint160(0x1000 + i));
        }

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            fuzzHeirs,
            threshold,
            60
        );

        (, , , uint256 retrievedThreshold, ) = token.getHeartbeatConfig(tokenId);
        assertEq(retrievedThreshold, threshold);
        vm.stopPrank();
    }

    /// @notice Fuzz test: heartbeat interval
    /// @dev Test various heartbeat intervals
    function testFuzz_HeartbeatInterval(uint256 interval) public {
        vm.assume(interval >= 60 && interval <= 30 days); // Must be >= 60

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            interval
        );

        (, uint256 retrievedInterval, , , ) = token.getHeartbeatConfig(tokenId);
        assertEq(retrievedInterval, interval);
        vm.stopPrank();
    }

    /// @notice Fuzz test: heartbeat timing
    /// @dev Test that heartbeat works at various times before expiry
    function testFuzz_HeartbeatTiming(uint256 waitTime) public {
        vm.assume(waitTime > 0 && waitTime <= 100);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            120
        );

        vm.warp(block.timestamp + waitTime);

        token.heartbeat(tokenId);

        (uint256 lastHeartbeat, , , , ) = token.getHeartbeatConfig(tokenId);
        assertEq(lastHeartbeat, block.timestamp);
        vm.stopPrank();
    }

    /// @notice Fuzz test: attestation with missed heartbeat
    /// @dev Test attestation works after various missed heartbeat durations
    function testFuzz_AttestationAfterMissedHeartbeat(uint256 missedDuration) public {
        vm.assume(missedDuration >= 61 && missedDuration <= 1000);

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.startPrank(owner);
        uint256 tokenId = token.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days,
            heirs,
            2,
            60
        );
        vm.stopPrank();

        // Miss heartbeat
        vm.warp(block.timestamp + missedDuration);

        // Attest from heirs
        vm.prank(heirs[0]);
        token.attestDeath(tokenId);

        vm.prank(heirs[1]);
        token.attestDeath(tokenId);

        (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
        assertEq(uint8(state), uint8(ConsentToken.State.DECEASED));
    }
}
