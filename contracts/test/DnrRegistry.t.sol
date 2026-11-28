// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {SummoningPass} from "../src/SummoningPass.sol";
import {DnrRegistry} from "../src/DnrRegistry.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";

/// Specs 12 and 13: vault index CIDs and recording provenance
contract DnrRegistryTest is Test {
    ConsentToken ct;
    SummoningPass sp;
    DnrRegistry reg;

    address owner = address(0x1);
    address heir = address(0x2);
    address grantee = address(0x4);
    address recorder = address(0x7);
    uint256 tokenId;

    event VaultIndexSet(uint256 indexed tokenId, string cid);
    event RecordingSigned(uint256 indexed passId, uint256 indexed consentTokenId, bytes32 indexed manifestHash);

    function setUp() public {
        ct = new ConsentToken(IEAS(address(0)), bytes32(0));
        sp = new SummoningPass(address(ct), address(0), address(0), address(0));
        reg = new DnrRegistry(address(ct), address(sp), recorder);

        string[] memory scopes = new string[](1);
        scopes[0] = "voice";
        address[] memory heirs = new address[](1);
        heirs[0] = heir;
        vm.prank(owner);
        tokenId = ct.mint(scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, block.timestamp + 365 days, heirs, 1, 60);
    }

    function _killAndGrant() internal returns (uint256 passId) {
        vm.warp(block.timestamp + 61);
        vm.prank(heir);
        ct.attestDeath(tokenId);
        string[] memory s = new string[](1);
        s[0] = "voice";
        vm.prank(heir);
        sp.proposePass(tokenId, grantee, block.timestamp + 1 days, s, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE);
        return 0;
    }

    function test_ownerSetsVaultIndex() public {
        vm.expectEmit(true, false, false, true);
        emit VaultIndexSet(tokenId, "bafyindex1");
        vm.prank(owner);
        reg.setVaultIndex(tokenId, "bafyindex1");
        assertEq(reg.vaultIndex(tokenId), "bafyindex1");

        vm.prank(owner);
        reg.setVaultIndex(tokenId, "bafyindex2");
        assertEq(reg.vaultIndex(tokenId), "bafyindex2");
    }

    function test_onlyOwnerWhileAliveSetsVaultIndex() public {
        vm.prank(heir);
        vm.expectRevert(DnrRegistry.OnlyOwner.selector);
        reg.setVaultIndex(tokenId, "bafy");

        vm.prank(owner);
        vm.expectRevert(DnrRegistry.EmptyCid.selector);
        reg.setVaultIndex(tokenId, "");

        _killAndGrant();
        // After death the token is in estate custody: nobody can repoint the vault
        vm.prank(owner);
        vm.expectRevert(DnrRegistry.OnlyOwner.selector);
        reg.setVaultIndex(tokenId, "bafy");
        address custody = ct.ESTATE_CUSTODY();
        vm.prank(custody);
        vm.expectRevert(DnrRegistry.TokenNotAlive.selector);
        reg.setVaultIndex(tokenId, "bafy");
    }

    function test_recordsWhilePassIsValid() public {
        uint256 passId = _killAndGrant();
        bytes32 h = keccak256("manifest");
        vm.expectEmit(true, true, true, true);
        emit RecordingSigned(passId, tokenId, h);
        vm.prank(recorder);
        reg.recordRecording(passId, h);
        (bool recorded, uint256 p) = reg.recordingPass(h);
        assertTrue(recorded);
        assertEq(p, passId);

        vm.prank(recorder);
        vm.expectRevert(DnrRegistry.AlreadyRecorded.selector);
        reg.recordRecording(passId, h);
    }

    function test_refusesRevokedOrMissingPass() public {
        uint256 passId = _killAndGrant();
        vm.prank(recorder);
        vm.expectRevert(DnrRegistry.PassNotValid.selector);
        reg.recordRecording(99, keccak256("x"));

        vm.prank(heir);
        sp.revokePass(passId);
        vm.prank(recorder);
        vm.expectRevert(DnrRegistry.PassNotValid.selector);
        reg.recordRecording(passId, keccak256("y"));
    }

    function test_onlyRecorderRecords() public {
        uint256 passId = _killAndGrant();
        vm.prank(grantee);
        vm.expectRevert(DnrRegistry.OnlyRecorder.selector);
        reg.recordRecording(passId, keccak256("z"));
        (bool recorded,) = reg.recordingPass(keccak256("z"));
        assertFalse(recorded);
    }
}
