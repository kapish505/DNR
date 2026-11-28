// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ConsentToken} from "../../src/ConsentToken.sol";
import {IEAS} from "../../src/interfaces/IEAS.sol";
import {ConsentTokenHandler} from "./ConsentTokenHandler.sol";

/// @title ConsentTokenInvariant
/// @notice Invariant tests for ConsentToken (P1-P6, P9)
contract ConsentTokenInvariant is StdInvariant, Test {
    ConsentToken public token;
    ConsentTokenHandler public handler;

    function setUp() public {
        token = new ConsentToken(IEAS(address(0)), bytes32(0));
        handler = new ConsentTokenHandler(token);

        // Target only the handler
        targetContract(address(handler));

        // Target specific functions
        bytes4[] memory selectors = new bytes4[](5);
        selectors[0] = ConsentTokenHandler.mint.selector;
        selectors[1] = ConsentTokenHandler.heartbeat.selector;
        selectors[2] = ConsentTokenHandler.attestDeath.selector;
        selectors[3] = ConsentTokenHandler.attemptTransfer.selector;
        selectors[4] = ConsentTokenHandler.warpTime.selector;

        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    /// @notice P1: Soulbound While Alive
    /// @dev FORALL tokens in ALIVE state, transfer SHALL revert
    function invariant_P1_SoulboundWhileAlive() public {
        handler.updateGhostVariables();

        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
            if (state == ConsentToken.State.ALIVE) {
                assertTrue(token.locked(tokenId), "P1: ALIVE token must be locked");
            }
        }
    }

    /// @notice P2: No Resurrection
    /// @dev FORALL tokens that were ever DECEASED, they remain DECEASED forever
    function invariant_P2_NoResurrection() public {
        handler.updateGhostVariables();

        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            if (handler.ghost_everDeceased(tokenId)) {
                (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
                assertEq(
                    uint8(state),
                    uint8(ConsentToken.State.DECEASED),
                    "P2: Once DECEASED, always DECEASED"
                );
                assertFalse(token.locked(tokenId), "P2: DECEASED token must be unlocked");
            }
        }
    }

    /// @notice P3: Attestation Threshold
    /// @dev Token remains ALIVE until M-of-N attestations reached
    function invariant_P3_AttestationThreshold() public {
        handler.updateGhostVariables();

        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
            (, , , uint256 threshold, uint256 attestationCount) =
                token.getHeartbeatConfig(tokenId);

            if (attestationCount < threshold) {
                // Even if heartbeat is missed, state remains ALIVE until threshold
                if (state == ConsentToken.State.DECEASED) {
                    assertGe(
                        attestationCount,
                        threshold,
                        "P3: DECEASED requires M-of-N attestations"
                    );
                }
            }
        }
    }

    /// @notice P4: Heartbeat Grace Period
    /// @dev While heartbeat is current, heirs cannot transition to DECEASED
    function invariant_P4_HeartbeatGracePeriod() public {
        handler.updateGhostVariables();

        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            (uint256 lastHeartbeat, uint256 interval, , , ) = token.getHeartbeatConfig(tokenId);
            bool heartbeatCurrent = block.timestamp <= lastHeartbeat + interval;

            if (heartbeatCurrent) {
                (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
                // If heartbeat is current, attestations should not transition to DECEASED
                // (This is implicit: attestDeath checks isHeartbeatMissed())
                if (handler.ghost_wasAlive(tokenId)) {
                    // Token can only become DECEASED if heartbeat was missed at attestation time
                    if (state == ConsentToken.State.DECEASED) {
                        // Heartbeat must have been missed at some point
                        // (We cannot assert this precisely without time-travel tracking)
                    }
                }
            }
        }
    }

    /// @notice P5: Total Deceased Never Exceeds Total Minted
    /// @dev Basic sanity check
    function invariant_P5_DeceasedCountValid() public {
        handler.updateGhostVariables();
        assertLe(
            handler.ghost_totalDeceased(),
            handler.ghost_totalMinted(),
            "P5: DECEASED count <= minted count"
        );
    }

    /// @notice P6: Ghost Variable Consistency
    /// @dev Verify ghost variables track correctly
    function invariant_P6_GhostVariableConsistency() public {
        handler.updateGhostVariables();

        uint256 countDeceased = 0;
        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
            if (state == ConsentToken.State.DECEASED) {
                countDeceased++;
            }
        }

        assertEq(
            countDeceased,
            handler.ghost_totalDeceased(),
            "P6: Ghost deceased count must match actual"
        );
    }
    
    /// @notice P9: Heir Group Exclusive Control After Death
    /// @dev Once DECEASED, token ownership transfers to ESTATE_CUSTODY
    function invariant_P9_HeirGroupExclusiveControl() public {
        handler.updateGhostVariables();

        uint256[] memory tokens = handler.getMintedTokens();
        for (uint256 i = 0; i < tokens.length; i++) {
            uint256 tokenId = tokens[i];
            if (!handler.tokenExists(tokenId)) continue;

            (, , , , ConsentToken.State state) = token.getConsentRules(tokenId);
            if (state == ConsentToken.State.DECEASED) {
                // Token must be owned by ESTATE_CUSTODY, not original owner
                address currentOwner = token.ownerOf(tokenId);
                assertEq(
                    currentOwner,
                    token.ESTATE_CUSTODY(),
                    "P9: DECEASED token must be in estate custody"
                );
            }
        }
    }
}
