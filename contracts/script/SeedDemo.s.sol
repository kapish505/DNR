// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {SummoningPass} from "../src/SummoningPass.sol";

/// @title SeedDemo
/// @notice Seeds the deployed contracts with demo data for testing
/// @dev Mints consent token, waits for heartbeat lapse, collects attestations, proposes pass
contract SeedDemo is Script {
    ConsentToken public consentToken;
    SummoningPass public summoningPass;

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);

        // Load deployed addresses
        address consentTokenAddr = vm.envAddress("CONSENT_TOKEN_ADDRESS");
        address summoningPassAddr = vm.envAddress("SUMMONING_PASS_ADDRESS");

        consentToken = ConsentToken(consentTokenAddr);
        summoningPass = SummoningPass(summoningPassAddr);

        vm.startBroadcast(deployerPrivateKey);

        // Step 1: Mint consent token with 60-second heartbeat for demo
        console2.log("Step 1: Minting consent token...");

        string[] memory scopes = new string[](2);
        scopes[0] = "text";
        scopes[1] = "voice";

        // Heirs must be real wallets (e.g. the heirs' Privy wallets) so they can attest in the UI
        address[] memory heirs = new address[](3);
        heirs[0] = vm.envAddress("HEIR1_ADDRESS");
        heirs[1] = vm.envAddress("HEIR2_ADDRESS");
        heirs[2] = vm.envAddress("HEIR3_ADDRESS");

        uint256 tokenId = consentToken.mint(
            scopes,
            ConsentToken.Audience.FAMILY_ONLY,
            ConsentToken.Purpose.PRIVATE,
            block.timestamp + 365 days, // consent expiry
            heirs,
            2, // 2-of-3 threshold
            60 // 60-second heartbeat for demo
        );

        console2.log("  Token minted:", tokenId);
        console2.log("  Owner:", deployer);
        console2.log("    Heir 1:", heirs[0]);
        console2.log("    Heir 2:", heirs[1]);
        console2.log("    Heir 3:", heirs[2]);

        // Step 2: Send one heartbeat
        console2.log("Step 2: Sending initial heartbeat...");
        consentToken.heartbeat(tokenId);
        console2.log("  Heartbeat sent");

        console2.log("=== DEMO READY ===");
        console2.log("Token ID:", tokenId);
        console2.log("Next steps:");
        console2.log("1. Stop heartbeats for 61+ seconds");
        console2.log("2. Heir 1 and heir 2 call attestDeath (2-of-3 threshold)");
        console2.log("3. An heir calls summoningPass.proposePass; a second heir calls approvePass");
        console2.log("   FAMILY_ONLY consent: the grantee must be one of the heirs");
        console2.log("Estate page: http://localhost:3000/estate/", tokenId);

        vm.stopBroadcast();
    }
}
