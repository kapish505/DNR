// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../../src/ConsentToken.sol";

/// @title ConsentTokenHandler
/// @notice Handler contract for invariant testing ConsentToken
/// @dev Generates bounded random actions and tracks ghost variables
contract ConsentTokenHandler is Test {
    ConsentToken public token;

    // Ghost variables for invariant checking
    uint256 public ghost_totalMinted;
    uint256 public ghost_totalDeceased;
    uint256 public ghost_totalTransferAttempts;
    uint256 public ghost_totalHeartbeats;
    mapping(uint256 => bool) public ghost_wasAlive;
    mapping(uint256 => bool) public ghost_everDeceased;
    mapping(uint256 => uint256) public ghost_attestationCount;

    // Actors
    address[] public actors;
    address public currentActor;

    // Minted tokens
    uint256[] public mintedTokens;
    mapping(uint256 => bool) public tokenExists;

    constructor(ConsentToken _token) {
        token = _token;

        // Setup actors
        actors.push(address(0x1111));
        actors.push(address(0x2222));
        actors.push(address(0x3333));
        actors.push(address(0x4444));
        actors.push(address(0x5555));
    }

    /// @notice Mint a new consent token
    function mint(
        uint256 actorSeed,
        uint256 scopeCount,
        uint8 audience,
        uint8 purpose,
        uint256 expiryDelta,
        uint256 heirCount,
        uint256 threshold,
        uint256 interval
    ) public {
        // Bound inputs
        currentActor = actors[actorSeed % actors.length];
        scopeCount = bound(scopeCount, 1, 5);
        audience = uint8(bound(audience, 0, 1));
        purpose = uint8(bound(purpose, 0, 1));
        expiryDelta = bound(expiryDelta, 1 days, 365 days);
        heirCount = bound(heirCount, 1, 5);
        threshold = bound(threshold, 1, heirCount);
        interval = bound(interval, 10, 300);

        // Build scopes
        string[] memory scopes = new string[](scopeCount);
        for (uint256 i = 0; i < scopeCount; i++) {
            scopes[i] = string(abi.encodePacked("scope", vm.toString(i)));
        }

        // Build heirs
        address[] memory heirs = new address[](heirCount);
        for (uint256 i = 0; i < heirCount; i++) {
            heirs[i] = address(uint160(0x6000 + i));
        }

        vm.startPrank(currentActor);
        try token.mint(
            scopes,
            ConsentToken.Audience(audience),
            ConsentToken.Purpose(purpose),
            block.timestamp + expiryDelta,
            heirs,
            threshold,
            interval
        ) returns (uint256 tokenId) {
            mintedTokens.push(tokenId);
            tokenExists[tokenId] = true;
            ghost_totalMinted++;
            ghost_wasAlive[tokenId] = true;
            vm.stopPrank();
        } catch {
            vm.stopPrank();
        }
    }

    /// @notice Send heartbeat for a token
    function heartbeat(uint256 tokenIndexSeed) public {
        if (mintedTokens.length == 0) return;

        uint256 tokenId = mintedTokens[tokenIndexSeed % mintedTokens.length];
        address owner = token.ownerOf(tokenId);

        vm.startPrank(owner);
        try token.heartbeat(tokenId) {
            ghost_totalHeartbeats++;
            vm.stopPrank();
        } catch {
            vm.stopPrank();
        }
    }

    /// @notice Attest death for a token
    function attestDeath(uint256 tokenIndexSeed, uint256 heirSeed) public {
        if (mintedTokens.length == 0) return;

        uint256 tokenId = mintedTokens[tokenIndexSeed % mintedTokens.length];

        (, , address[] memory heirs, , ) = token.getHeartbeatConfig(tokenId);
        if (heirs.length == 0) return;

        address heir = heirs[heirSeed % heirs.length];

        vm.startPrank(heir);
        try token.attestDeath(tokenId) {
            ghost_attestationCount[tokenId]++;
            vm.stopPrank();
        } catch {
            vm.stopPrank();
        }
    }

    /// @notice Attempt transfer (should always revert if ALIVE)
    function attemptTransfer(uint256 tokenIndexSeed, uint256 recipientSeed) public {
        if (mintedTokens.length == 0) return;

        uint256 tokenId = mintedTokens[tokenIndexSeed % mintedTokens.length];
        address from = token.ownerOf(tokenId);
        address to = actors[recipientSeed % actors.length];

        if (to == from) return;
        // No one holds a key for the custody address, so it is never a real sender
        if (from == token.ESTATE_CUSTODY()) return;

        vm.startPrank(from);
        try token.transferFrom(from, to, tokenId) {
            ghost_totalTransferAttempts++;
            vm.stopPrank();
        } catch {
            ghost_totalTransferAttempts++;
            vm.stopPrank();
        }
    }

    /// @notice Warp time forward
    function warpTime(uint256 delta) public {
        delta = bound(delta, 1, 600);
        vm.warp(block.timestamp + delta);
    }

    /// @notice Track when tokens become deceased
    function _trackStateChanges() internal {
        for (uint256 i = 0; i < mintedTokens.length; i++) {
            uint256 tokenId = mintedTokens[i];
            if (!tokenExists[tokenId]) continue;

            (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
            if (state == ConsentToken.State.DECEASED) {
                if (!ghost_everDeceased[tokenId]) {
                    ghost_everDeceased[tokenId] = true;
                    ghost_totalDeceased++;
                }
            }
        }
    }

    /// @notice Call before each invariant check
    function updateGhostVariables() public {
        _trackStateChanges();
    }

    /// @notice Get all minted tokens
    /// @return Array of all minted token IDs
    function getMintedTokens() public view returns (uint256[] memory) {
        return mintedTokens;
    }
}
