// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {DnrRegistry} from "../src/DnrRegistry.sol";

/// Specs 12 and 13: the companion registry (vault index CIDs, recording provenance).
/// Needs CONSENT_TOKEN_ADDRESS, SUMMONING_PASS_ADDRESS and PROVENANCE_RECORDER (the voice service's address).
contract DeployRegistry is Script {
    function run() external {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        DnrRegistry registry = new DnrRegistry(
            vm.envAddress("CONSENT_TOKEN_ADDRESS"), vm.envAddress("SUMMONING_PASS_ADDRESS"), vm.envAddress("PROVENANCE_RECORDER")
        );
        vm.stopBroadcast();
        console2.log("DnrRegistry:", address(registry));
    }
}
