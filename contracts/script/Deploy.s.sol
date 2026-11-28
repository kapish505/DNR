// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {SummoningPass} from "../src/SummoningPass.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";
import {EstateAccount} from "../src/EstateAccount.sol";
import {PrivateRulesVerifier} from "../src/verifiers/PrivateRulesVerifier.sol";

/// @notice The part of EAS's SchemaRegistry this script uses
interface ISchemaRegistry {
    struct SchemaRecord {
        bytes32 uid;
        address resolver;
        bool revocable;
        string schema;
    }

    function register(string calldata schema, address resolver, bool revocable) external returns (bytes32);
    function getSchema(bytes32 uid) external view returns (SchemaRecord memory);
}

/// @title Deploy
/// @notice Deployment script for DNR contracts to Ethereum Sepolia
/// @dev Writes addresses to deployments/sepolia.json
contract Deploy is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        
        // EAS on Ethereum Sepolia (confirmed on chain 2026-11-27: EAS.getSchemaRegistry() returns the registry)
        address eas = vm.envOr("EAS_ADDRESS", address(0xC2679fBD37d54388Ce493F1DB75320D236e1815e));
        address registry = vm.envOr("EAS_SCHEMA_REGISTRY", address(0x0a7E2Ff54e76B8E6659aedc9103FB21c038050D0));

        // Spec 8: the registrar's death attestation names the consent contract and token.
        // UID is deterministic: keccak256(abi.encodePacked(schema, resolver, revocable)).
        string memory deathSchemaDef = "address consentToken,uint256 tokenId";
        bytes32 deathSchema = keccak256(abi.encodePacked(deathSchemaDef, address(0), true));

        vm.startBroadcast(deployerPrivateKey);

        if (ISchemaRegistry(registry).getSchema(deathSchema).uid == bytes32(0)) {
            ISchemaRegistry(registry).register(deathSchemaDef, address(0), true);
            console2.log("Registered DNR death schema");
        }
        console2.log("Death schema UID:");
        console2.logBytes32(deathSchema);

        // Deploy ConsentToken
        ConsentToken consentToken = new ConsentToken(IEAS(eas), deathSchema);
        console2.log("ConsentToken deployed at:", address(consentToken));

        // Deploy SummoningPass
        SummoningPass summoningPass = _deploySummoningPass(address(consentToken));
        console2.log("SummoningPass deployed at:", address(summoningPass));

        vm.stopBroadcast();

        _writeDeployment(address(consentToken), address(summoningPass), eas, registry, deathSchema, vm.addr(deployerPrivateKey));
        console2.log("PrivateRulesVerifier:", address(summoningPass.rulesVerifier()));
        console2.log("EstateAccount implementation:", summoningPass.estateImplementation());

        // Log for .env
        console2.log("\n=== Add to .env ===");
        console2.log("CONSENT_TOKEN_ADDRESS:", address(consentToken));
        console2.log("SUMMONING_PASS_ADDRESS:", address(summoningPass));
        
        console2.log("\n=== Verify on Etherscan ===");
        console2.log("ConsentToken:", address(consentToken));
        console2.log("SummoningPass:", address(summoningPass));
    }

    function _writeDeployment(
        address consentToken,
        address summoningPass,
        address eas,
        address registry,
        bytes32 deathSchema,
        address deployer
    ) internal {
        vm.serializeAddress("contracts", "ConsentToken", consentToken);
        vm.serializeAddress("contracts", "EstateAccount", SummoningPass(summoningPass).estateImplementation());
        vm.serializeAddress("contracts", "PrivateRulesVerifier", address(SummoningPass(summoningPass).rulesVerifier()));
        string memory contractsJson = vm.serializeAddress("contracts", "SummoningPass", summoningPass);
        vm.serializeAddress("eas", "EAS", eas);
        vm.serializeAddress("eas", "SchemaRegistry", registry);
        string memory easJson = vm.serializeBytes32("eas", "deathSchema", deathSchema);
        vm.serializeString("root", "network", "sepolia");
        vm.serializeUint("root", "chainId", block.chainid);
        vm.serializeUint("root", "timestamp", block.timestamp);
        vm.serializeAddress("root", "deployer", deployer);
        vm.serializeString("root", "contracts", contractsJson);
        string memory json = vm.serializeString("root", "eas", easJson);
        vm.writeJson(json, "deployments/sepolia.json");
        console2.log("Deployment info written to: deployments/sepolia.json");
    }

    /// Spec 9: estates are ERC-6551 accounts from the canonical registry, using DNR's implementation.
    /// The implementation holds no ConsentToken address, so ESTATE_IMPLEMENTATION reuses a deployed one.
    /// Spec 11: the private-rules verifier (circuits/private_rules).
    function _deploySummoningPass(address consentToken) internal returns (SummoningPass) {
        address registry6551 = vm.envOr("ERC6551_REGISTRY", address(0x000000006551c19487814612e58FE06813775758));
        address estateImpl = vm.envOr("ESTATE_IMPLEMENTATION", address(0));
        if (estateImpl == address(0)) estateImpl = address(new EstateAccount());
        address verifier = vm.envOr("PRIVATE_RULES_VERIFIER", address(0));
        if (verifier == address(0)) verifier = address(new PrivateRulesVerifier());
        return new SummoningPass(consentToken, registry6551, estateImpl, verifier);
    }
}
