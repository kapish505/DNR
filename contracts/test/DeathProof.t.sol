// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {IEAS, Attestation} from "../src/interfaces/IEAS.sol";

/// Stand-in for EAS: tests write attestations directly
contract MockEAS is IEAS {
    mapping(bytes32 => Attestation) internal _atts;

    function put(Attestation memory a) external {
        _atts[a.uid] = a;
    }

    function revoke(bytes32 uid) external {
        _atts[uid].revocationTime = uint64(block.timestamp);
    }

    function getAttestation(bytes32 uid) external view returns (Attestation memory) {
        return _atts[uid];
    }
}

/// Spec 8 (death-proof)
contract DeathProofTest is Test {
    bytes32 internal constant SCHEMA = keccak256(abi.encodePacked("address consentToken,uint256 tokenId", address(0), true));
    uint64 internal constant WINDOW = 120;

    MockEAS internal eas;
    ConsentToken internal ct;

    address internal owner = address(0xA11CE);
    address internal heir1 = address(0x1001);
    address internal heir2 = address(0x1002);
    address internal heir3 = address(0x1003);
    address internal registrar = address(0x7E6);
    address internal stranger = address(0xBAD);
    uint256 internal tokenId;
    uint256 internal nonce;

    function setUp() public {
        eas = new MockEAS();
        ct = new ConsentToken(IEAS(address(eas)), SCHEMA);
        vm.warp(1_000_000);

        address[] memory heirs = new address[](3);
        (heirs[0], heirs[1], heirs[2]) = (heir1, heir2, heir3);
        address[] memory registrars = new address[](1);
        registrars[0] = registrar;
        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.prank(owner);
        tokenId = ct.mintWithDeathProof(
            scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, block.timestamp + 365 days, heirs, 2, 60, registrars, WINDOW
        );
    }

    // ---------- helpers ----------

    function _state() internal view returns (ConsentToken.State s) {
        (,,,, s) = ct.getConsentRules(tokenId);
    }

    function _miss() internal {
        vm.warp(block.timestamp + 61);
    }

    function _attest(address heir) internal {
        vm.prank(heir);
        ct.attestDeath(tokenId);
    }

    function _registrarProof(address attester, uint256 forToken, bytes32 schema) internal returns (bytes32 uid) {
        uid = keccak256(abi.encode("att", ++nonce));
        eas.put(
            Attestation({
                uid: uid,
                schema: schema,
                time: uint64(block.timestamp),
                expirationTime: 0,
                revocationTime: 0,
                refUID: bytes32(0),
                recipient: address(0),
                attester: attester,
                revocable: true,
                data: abi.encode(address(ct), forToken)
            })
        );
    }

    function _proof() internal returns (bytes32 uid) {
        uid = _registrarProof(registrar, tokenId, SCHEMA);
        ct.submitDeathProof(tokenId, uid);
    }

    // ---------- R2: claims ----------

    function test_QuorumAloneDoesNotKill() public {
        _miss();
        _attest(heir1);
        _attest(heir2);
        assertEq(uint256(_state()), uint256(ConsentToken.State.ALIVE), "heirs alone made DECEASED");
        (,, uint64 openedAt, uint64 quorumAt,,, address[] memory attesters) = ct.getDeathProof(tokenId);
        assertGt(openedAt, 0);
        assertGt(quorumAt, 0);
        assertEq(attesters.length, 2);
    }

    // ---------- R3: all three conditions ----------

    function test_FullPathAfterWindow() public {
        _miss();
        _attest(heir1);
        _attest(heir2);
        _proof();

        vm.expectRevert();
        ct.finalizeDeath(tokenId); // window still open

        vm.warp(block.timestamp + WINDOW);
        vm.prank(stranger); // anyone may finalize
        ct.finalizeDeath(tokenId);
        assertEq(uint256(_state()), uint256(ConsentToken.State.DECEASED));
        assertEq(ct.ownerOf(tokenId), ct.ESTATE_CUSTODY());
    }

    function test_FinalizeNamesTheMissingCondition() public {
        vm.expectRevert(ConsentToken.NoOpenClaim.selector);
        ct.finalizeDeath(tokenId);

        _miss();
        _attest(heir1);
        vm.expectRevert(ConsentToken.QuorumNotReached.selector);
        ct.finalizeDeath(tokenId);

        _attest(heir2);
        vm.expectRevert(ConsentToken.DeathProofMissing.selector);
        ct.finalizeDeath(tokenId);
    }

    function test_WindowCountsFromTheLaterOfQuorumAndProof() public {
        _miss();
        _attest(heir1);
        _proof(); // proof first
        vm.warp(block.timestamp + WINDOW + 10);
        _attest(heir2); // quorum later: window restarts from here

        vm.expectRevert();
        ct.finalizeDeath(tokenId);
        vm.warp(block.timestamp + WINDOW);
        ct.finalizeDeath(tokenId);
        assertEq(uint256(_state()), uint256(ConsentToken.State.DECEASED));
    }

    // ---------- P3: stale or wrong proof ----------

    function test_ProofFromNonRegistrarRejected() public {
        _miss();
        _attest(heir1);
        bytes32 uid = _registrarProof(stranger, tokenId, SCHEMA);
        vm.expectRevert(ConsentToken.InvalidDeathProof.selector);
        ct.submitDeathProof(tokenId, uid);
    }

    function test_ProofForOtherTokenOrSchemaRejected() public {
        _miss();
        _attest(heir1);
        bytes32 wrongToken = _registrarProof(registrar, tokenId + 1, SCHEMA);
        vm.expectRevert(ConsentToken.InvalidDeathProof.selector);
        ct.submitDeathProof(tokenId, wrongToken);

        bytes32 wrongSchema = _registrarProof(registrar, tokenId, keccak256("other"));
        vm.expectRevert(ConsentToken.InvalidDeathProof.selector);
        ct.submitDeathProof(tokenId, wrongSchema);
    }

    function test_ProofMadeBeforeClaimRejected() public {
        bytes32 early = _registrarProof(registrar, tokenId, SCHEMA);
        _miss();
        _attest(heir1);
        vm.expectRevert(ConsentToken.InvalidDeathProof.selector);
        ct.submitDeathProof(tokenId, early);
    }

    function test_ProofRevokedAfterSubmitBlocksFinalize() public {
        _miss();
        _attest(heir1);
        _attest(heir2);
        bytes32 uid = _proof();
        eas.revoke(uid);
        vm.warp(block.timestamp + WINDOW);
        vm.expectRevert(ConsentToken.InvalidDeathProof.selector);
        ct.finalizeDeath(tokenId);
    }

    // ---------- R4: the owner can come back ----------

    function test_HeartbeatCancelsAndFlagsAttesters() public {
        _miss();
        _attest(heir1);
        _attest(heir2);
        _proof();

        address[] memory flagged = new address[](2);
        (flagged[0], flagged[1]) = (heir1, heir2);
        vm.expectEmit(true, true, false, true, address(ct));
        emit ConsentToken.ClaimCancelled(tokenId, 0, flagged);
        vm.prank(owner);
        ct.heartbeat(tokenId);

        assertEq(uint256(_state()), uint256(ConsentToken.State.ALIVE));
        (,, uint64 openedAt,,, bytes32 uid,) = ct.getDeathProof(tokenId);
        assertEq(openedAt, 0);
        assertEq(uid, bytes32(0));

        // Old attestations do not count towards a new claim
        vm.warp(block.timestamp + WINDOW * 10);
        vm.expectRevert(ConsentToken.NoOpenClaim.selector);
        ct.finalizeDeath(tokenId);
    }

    function test_CannotChangeRegistrarsDuringClaim() public {
        _miss();
        _attest(heir1);
        address[] memory registrars = new address[](1);
        registrars[0] = stranger;
        vm.prank(owner);
        vm.expectRevert(ConsentToken.ClaimIsOpen.selector);
        ct.updateDeathProof(tokenId, registrars, WINDOW);
    }

    function test_InvalidConfigRejected() public {
        address[] memory none = new address[](0);
        address[] memory one = new address[](1);
        one[0] = registrar;
        string[] memory scopes = new string[](1);
        scopes[0] = "text";
        address[] memory heirs = new address[](1);
        heirs[0] = heir1;

        vm.startPrank(owner);
        vm.expectRevert(ConsentToken.InvalidRegistrars.selector);
        ct.mintWithDeathProof(scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, block.timestamp + 1 days, heirs, 1, 60, none, WINDOW);
        vm.expectRevert(ConsentToken.InvalidChallengeWindow.selector);
        ct.mintWithDeathProof(scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, block.timestamp + 1 days, heirs, 1, 60, one, 60);
        vm.stopPrank();
    }

    // ---------- properties ----------

    /// P2: whatever has happened on the claim, an owner heartbeat before finalisation restores ALIVE with no claim
    function testFuzz_OwnerAlwaysWinsTheWindow(uint8 attesters, bool withProof, uint32 wait) public {
        _miss();
        uint256 n = bound(attesters, 1, 3);
        address[3] memory hs = [heir1, heir2, heir3];
        for (uint256 i = 0; i < n; i++) _attest(hs[i]);
        if (withProof) _proof();
        vm.warp(block.timestamp + bound(wait, 0, WINDOW - 1));

        vm.prank(owner);
        ct.heartbeat(tokenId);

        assertEq(uint256(_state()), uint256(ConsentToken.State.ALIVE));
        (,, uint64 openedAt,,,,) = ct.getDeathProof(tokenId);
        assertEq(openedAt, 0);
        vm.expectRevert(ConsentToken.NoOpenClaim.selector);
        ct.finalizeDeath(tokenId);
    }

    /// P1: finalize succeeds only when quorum, proof and a full window all hold
    function testFuzz_AllThreeOrNothing(uint8 attesters, bool withProof, uint32 wait) public {
        _miss();
        uint256 n = bound(attesters, 1, 3);
        address[3] memory hs = [heir1, heir2, heir3];
        for (uint256 i = 0; i < n; i++) _attest(hs[i]);
        if (withProof) _proof();
        uint256 waited = bound(wait, 0, WINDOW * 3);
        vm.warp(block.timestamp + waited);

        bool shouldPass = n >= 2 && withProof && waited >= WINDOW;
        if (shouldPass) {
            ct.finalizeDeath(tokenId);
            assertEq(uint256(_state()), uint256(ConsentToken.State.DECEASED));
        } else {
            vm.expectRevert();
            ct.finalizeDeath(tokenId);
            assertEq(uint256(_state()), uint256(ConsentToken.State.ALIVE));
        }
    }
}
