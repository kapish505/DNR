// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";
import {SummoningPass} from "../src/SummoningPass.sol";
import {PrivateRulesVerifier} from "../src/verifiers/PrivateRulesVerifier.sol";

/// Spec 11: private rules. The fixture is a real proof made by bb.js (the library the browser
/// uses) for rules {text, voice, likeness; ANYONE; COMMERCIAL; salt 12345} and the request
/// {text, voice; ANYONE; PRIVATE}.
contract PrivateRulesTest is Test {
    ConsentToken ct;
    SummoningPass sp;
    PrivateRulesVerifier verifier;

    address owner = address(0x1);
    address heir = address(0x2);
    address grantee = address(0x4);
    address notHeir = address(0x5);

    bytes32 commitment;
    bytes proof;
    uint256 tokenId;
    uint256 expiry;

    function setUp() public {
        string memory json = vm.readFile("contracts/test/fixtures/private_rules/proof.json");
        commitment = vm.parseJsonBytes32(json, ".commitment");
        proof = vm.parseJsonBytes(json, ".proof");

        ct = new ConsentToken(IEAS(address(0)), bytes32(0));
        verifier = new PrivateRulesVerifier();
        sp = new SummoningPass(address(ct), address(0), address(0), address(verifier));

        expiry = block.timestamp + 365 days;
        tokenId = _mintPrivate(commitment);
        _kill(tokenId);
    }

    function _mintPrivate(bytes32 c) internal returns (uint256 id) {
        address[] memory heirs = new address[](1);
        heirs[0] = heir;
        vm.prank(owner);
        id = ct.mintPrivate(c, expiry, heirs, 1, 60, new address[](0), 0);
    }

    function _kill(uint256 id) internal {
        vm.warp(block.timestamp + 61);
        vm.prank(heir);
        ct.attestDeath(id);
    }

    function _scopes(string memory a, string memory b) internal pure returns (string[] memory s) {
        s = new string[](2);
        s[0] = a;
        s[1] = b;
    }

    function _propose(uint256 id, string[] memory s, ConsentToken.Audience a, ConsentToken.Purpose p, bytes memory pr)
        internal
        returns (uint256)
    {
        vm.prank(heir);
        return sp.proposePassWithProof(id, grantee, block.timestamp + 30 days, s, a, p, pr);
    }

    // AC3: a valid proof mints the pass (threshold 1)
    function test_validProofMintsPass() public {
        _propose(tokenId, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
        assertEq(sp.ownerOf(0), grantee);
        assertTrue(sp.isValid(0));
        assertTrue(sp.hasValidPass(grantee, tokenId, keccak256("voice")));
        assertFalse(sp.hasValidPass(grantee, tokenId, keccak256("likeness")));
    }

    function test_scopeOrderDoesNotMatter() public {
        _propose(tokenId, _scopes("voice", "text"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
        assertTrue(sp.isValid(0));
    }

    // P3 / AC4: the proof is bound to the request
    function test_proofFailsForAnyOtherRequest() public {
        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(tokenId, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.COMMERCIAL, proof);

        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(tokenId, _scopes("text", "likeness"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);

        string[] memory one = new string[](1);
        one[0] = "text";
        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(tokenId, one, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);

        vm.prank(heir);
        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        sp.proposePassWithProof(tokenId, heir, block.timestamp + 30 days, _scopes("text", "voice"), ConsentToken.Audience.FAMILY_ONLY, ConsentToken.Purpose.PRIVATE, proof);
    }

    // P3 / AC4: the proof is bound to the commitment
    function test_proofFailsForAnotherCommitment() public {
        uint256 other = _mintPrivate(bytes32(uint256(commitment) - 1));
        _kill(other);
        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(other, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
    }

    function test_tamperedProofFails() public {
        bytes memory bad = bytes.concat(proof);
        bad[100] = bytes1(uint8(bad[100]) ^ 0x01);
        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(tokenId, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, bad);

        vm.expectRevert(SummoningPass.InvalidRulesProof.selector);
        _propose(tokenId, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, hex"00");
    }

    function test_plainProposalIsRefusedForPrivateRules() public {
        vm.prank(heir);
        vm.expectRevert(SummoningPass.ProofRequired.selector);
        sp.proposePass(tokenId, grantee, block.timestamp + 30 days, new string[](0), ConsentToken.Audience.FAMILY_ONLY, ConsentToken.Purpose.PRIVATE);
    }

    function test_proofPathIsRefusedForPublicRules() public {
        string[] memory s = new string[](1);
        s[0] = "text";
        address[] memory heirs = new address[](1);
        heirs[0] = heir;
        vm.prank(owner);
        uint256 pub = ct.mint(s, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.COMMERCIAL, expiry, heirs, 1, 60);
        _kill(pub);
        vm.expectRevert(SummoningPass.RulesArePublic.selector);
        _propose(pub, s, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
    }

    function test_disabledWithoutVerifier() public {
        SummoningPass off = new SummoningPass(address(ct), address(0), address(0), address(0));
        vm.prank(heir);
        vm.expectRevert(SummoningPass.PrivateRulesDisabled.selector);
        off.proposePassWithProof(tokenId, grantee, block.timestamp + 30 days, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
    }

    function test_otherChecksStillApply() public {
        vm.prank(notHeir);
        vm.expectRevert(SummoningPass.UnauthorizedHeir.selector);
        sp.proposePassWithProof(tokenId, grantee, block.timestamp + 30 days, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);

        vm.prank(heir);
        vm.expectRevert(SummoningPass.GranteeMustBeHeir.selector);
        sp.proposePassWithProof(tokenId, grantee, block.timestamp + 30 days, _scopes("text", "voice"), ConsentToken.Audience.FAMILY_ONLY, ConsentToken.Purpose.PRIVATE, proof);

        vm.prank(heir);
        vm.expectRevert(SummoningPass.InvalidExpiry.selector);
        sp.proposePassWithProof(tokenId, grantee, expiry + 1, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
    }

    function test_proofNeedsDeceased() public {
        uint256 alive = _mintPrivate(commitment);
        vm.expectRevert(SummoningPass.TokenNotDeceased.selector);
        _propose(alive, _scopes("text", "voice"), ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
    }

    function test_scopeMask() public view {
        assertEq(sp.scopeMask(_scopes("likeness", "text")), 5);
    }

    function test_scopeMaskRefusesUnknownAndDuplicates() public {
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        sp.scopeMask(_scopes("text", "text"));
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        sp.scopeMask(_scopes("text", "smell"));
        vm.expectRevert(SummoningPass.ConsentRulesViolated.selector);
        sp.scopeMask(new string[](0));
    }

    // AC1 / P2: only the commitment is stored
    function test_chainHoldsOnlyTheCommitment() public view {
        assertEq(ct.rulesCommitment(tokenId), commitment);
        (string[] memory s, ConsentToken.Audience a, ConsentToken.Purpose p,,) = ct.getConsentRules(tokenId);
        assertEq(s.length, 0);
        assertEq(uint8(a), 0);
        assertEq(uint8(p), 0);
    }

    function test_canReadRules() public {
        uint256 id = _mintPrivate(commitment);
        assertTrue(ct.canReadRules(id, owner));
        assertTrue(ct.canReadRules(id, heir));
        assertFalse(ct.canReadRules(id, notHeir));
        assertFalse(ct.canReadRules(id, address(0)));
        assertFalse(ct.canReadRules(999, owner));
        // After death the token sits in custody: heirs still read, the custody address does not
        assertTrue(ct.canReadRules(tokenId, heir));
        assertFalse(ct.canReadRules(tokenId, ct.ESTATE_CUSTODY()));
    }

    function test_invalidCommitmentsAreRefused() public {
        address[] memory heirs = new address[](1);
        heirs[0] = heir;
        vm.startPrank(owner);
        vm.expectRevert(ConsentToken.InvalidCommitment.selector);
        ct.mintPrivate(bytes32(0), expiry, heirs, 1, 60, new address[](0), 0);
        vm.expectRevert(ConsentToken.InvalidCommitment.selector);
        ct.mintPrivate(bytes32(type(uint256).max), expiry, heirs, 1, 60, new address[](0), 0);
        vm.stopPrank();
    }

    function test_switchBetweenPublicAndPrivateRules() public {
        uint256 id = _mintPrivate(commitment);
        string[] memory s = new string[](1);
        s[0] = "text";
        vm.prank(owner);
        ct.updateRules(id, s, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, expiry);
        assertEq(ct.rulesCommitment(id), bytes32(0));

        vm.prank(owner);
        ct.updatePrivateRules(id, commitment, expiry);
        assertEq(ct.rulesCommitment(id), commitment);
        (string[] memory after_,,,,) = ct.getConsentRules(id);
        assertEq(after_.length, 0);

        vm.prank(heir);
        vm.expectRevert(ConsentToken.OnlyOwner.selector);
        ct.updatePrivateRules(id, commitment, expiry);
    }

    function test_privateMintWithDeathProof() public {
        address[] memory heirs = new address[](1);
        heirs[0] = heir;
        address[] memory registrars = new address[](1);
        registrars[0] = address(0x99);
        vm.prank(owner);
        uint256 id = ct.mintPrivate(commitment, expiry, heirs, 1, 60, registrars, 120);
        (address[] memory r, uint64 w,,,,,) = ct.getDeathProof(id);
        assertEq(r.length, 1);
        assertEq(w, 120);
    }

    // AC5: what the proof costs, for the app's fixed gas limit
    function test_gas_proposeWithProof() public {
        string[] memory s = _scopes("text", "voice");
        uint256 deadline = block.timestamp + 30 days;
        vm.prank(heir);
        uint256 g = gasleft();
        sp.proposePassWithProof(tokenId, grantee, deadline, s, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, proof);
        emit log_named_uint("proposePassWithProof (threshold 1, mints) gas", g - gasleft());
    }
}
