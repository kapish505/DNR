// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {SummoningPass} from "../src/SummoningPass.sol";

/// @title Deploy
/// @notice Deployment script for DNR contracts to Ethereum Sepolia
/// @dev Writes addresses to deployments/sepolia.json
contract Deploy is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        
        vm.startBroadcast(deployerPrivateKey);

        // Deploy ConsentToken
        ConsentToken consentToken = new ConsentToken();
        console2.log("ConsentToken deployed at:", address(consentToken));

        // Deploy SummoningPass
        SummoningPass summoningPass = new SummoningPass(address(consentToken));
        console2.log("SummoningPass deployed at:", address(summoningPass));

        vm.stopBroadcast();

        // Write deployment info
        string memory deploymentJson = string(
            abi.encodePacked(
                '{\n',
                '  "network": "sepolia",\n',
                '  "chainId": 11155111,\n',
                '  "timestamp": ',
                vm.toString(block.timestamp),
                ',\n',
                '  "deployer": "',
                vm.toString(vm.addr(deployerPrivateKey)),
                '",\n',
                '  "contracts": {\n',
                '    "ConsentToken": "',
                vm.toString(address(consentToken)),
                '",\n',
                '    "SummoningPass": "',
                vm.toString(address(summoningPass)),
                '"\n',
                '  }\n',
                '}'
            )
        );

        string memory deploymentPath = "deployments/sepolia.json";
        vm.writeFile(deploymentPath, deploymentJson);
        console2.log("Deployment info written to:", deploymentPath);

        // Log for .env
        console2.log("\n=== Add to .env ===");
        console2.log("CONSENT_TOKEN_ADDRESS:", address(consentToken));
        console2.log("SUMMONING_PASS_ADDRESS:", address(summoningPass));
        
        console2.log("\n=== Verify on Etherscan ===");
        console2.log("ConsentToken:", address(consentToken));
        console2.log("SummoningPass:", address(summoningPass));
    }
}
