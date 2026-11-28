// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../../src/ConsentToken.sol";
import {IEAS} from "../../src/interfaces/IEAS.sol";
import {SummoningPass} from "../../src/SummoningPass.sol";

/// Spec 7 (heir-quorum-passes): granting is hard, stopping is easy.
/// P1: fewer than N approvals never mints a pass.
/// P2: any single heir's revoke of a valid pass always succeeds, immediately.
/// P3: an approval cannot be counted twice.
contract HeirQuorumFuzzTest is Test {
    ConsentToken internal consentToken;
    SummoningPass internal summoningPass;

    address internal constant OWNER = address(0xA11CE);
    address internal constant GRANTEE = address(0xB0B);

    function setUp() public {
        consentToken = new ConsentToken(IEAS(address(0)), bytes32(0));
        summoningPass = new SummoningPass(address(consentToken), address(0), address(0), address(0));
    }

    /// Mint a token with `m` heirs and threshold `n`, then take it to DECEASED.
    function _deceasedEstate(uint8 m, uint8 n) internal returns (uint256 tokenId, address[] memory heirs) {
        heirs = new address[](m);
        for (uint256 i = 0; i < m; i++) heirs[i] = address(uint160(0x1000 + i));

        string[] memory scopes = new string[](1);
        scopes[0] = "text";

        vm.prank(OWNER);
        tokenId = consentToken.mint(
            scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE, block.timestamp + 365 days, heirs, n, 60
        );

        vm.warp(block.timestamp + 61);
        for (uint256 i = 0; i < n; i++) {
            vm.prank(heirs[i]);
            consentToken.attestDeath(tokenId);
        }
    }

    function _propose(uint256 tokenId, address proposer) internal returns (uint256 proposalId) {
        string[] memory scopes = new string[](1);
        scopes[0] = "text";
        vm.prank(proposer);
        proposalId = summoningPass.proposePass(
            tokenId, GRANTEE, block.timestamp + 7 days, scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.PRIVATE
        );
    }

    function _passCount(uint256 tokenId) internal view returns (uint256) {
        return summoningPass.passesOf(tokenId, GRANTEE).length;
    }

    /// P1: with k < N distinct approvals (the proposer counts as one), no pass exists.
    function testFuzz_FewerThanQuorumNeverMints(uint8 mSeed, uint8 nSeed, uint8 kSeed) public {
        uint8 m = uint8(bound(mSeed, 2, 10));
        uint8 n = uint8(bound(nSeed, 2, m));
        uint8 k = uint8(bound(kSeed, 1, n - 1));
        (uint256 tokenId, address[] memory heirs) = _deceasedEstate(m, n);

        uint256 proposalId = _propose(tokenId, heirs[0]);
        for (uint256 i = 1; i < k; i++) {
            vm.prank(heirs[i]);
            summoningPass.approvePass(proposalId);
        }

        (,,,, uint256 approvals, bool executed) = summoningPass.getProposal(proposalId);
        assertEq(approvals, k, "approvals counted");
        assertFalse(executed, "executed below quorum");
        assertEq(_passCount(tokenId), 0, "pass minted below quorum");
    }

    /// The N-th distinct approval mints exactly one pass.
    function testFuzz_QuorumMintsExactlyOnce(uint8 mSeed, uint8 nSeed) public {
        uint8 m = uint8(bound(mSeed, 1, 10));
        uint8 n = uint8(bound(nSeed, 1, m));
        (uint256 tokenId, address[] memory heirs) = _deceasedEstate(m, n);

        uint256 proposalId = _propose(tokenId, heirs[0]);
        for (uint256 i = 1; i < n; i++) {
            vm.prank(heirs[i]);
            summoningPass.approvePass(proposalId);
        }
        assertEq(_passCount(tokenId), 1, "quorum did not mint exactly one pass");

        // Remaining heirs cannot push it further
        if (n < m) {
            vm.prank(heirs[n]);
            vm.expectRevert(SummoningPass.ProposalAlreadyExecuted.selector);
            summoningPass.approvePass(proposalId);
        }
    }

    /// P2: whichever heir revokes, the revoke succeeds at once and the pass is dead.
    function testFuzz_AnySingleHeirRevokes(uint8 mSeed, uint8 nSeed, uint8 who) public {
        uint8 m = uint8(bound(mSeed, 1, 10));
        uint8 n = uint8(bound(nSeed, 1, m));
        (uint256 tokenId, address[] memory heirs) = _deceasedEstate(m, n);

        uint256 proposalId = _propose(tokenId, heirs[0]);
        for (uint256 i = 1; i < n; i++) {
            vm.prank(heirs[i]);
            summoningPass.approvePass(proposalId);
        }
        uint256 passId = summoningPass.passesOf(tokenId, GRANTEE)[0];
        assertTrue(summoningPass.isValid(passId));

        // Any heir, including one who never approved
        vm.prank(heirs[bound(who, 0, m - 1)]);
        summoningPass.revokePass(passId);

        assertFalse(summoningPass.isValid(passId), "pass still valid after revoke");
        assertFalse(
            summoningPass.hasValidPass(GRANTEE, tokenId, keccak256(bytes("text"))), "vault rule still open after revoke"
        );
    }

    /// P3: the same heir approving again is refused and does not change the count.
    function testFuzz_ApprovalCountedOnce(uint8 mSeed, uint8 nSeed, uint8 who) public {
        uint8 m = uint8(bound(mSeed, 3, 10));
        uint8 n = uint8(bound(nSeed, 3, m));
        (uint256 tokenId, address[] memory heirs) = _deceasedEstate(m, n);
        uint256 proposalId = _propose(tokenId, heirs[0]);

        // One approval from a heir that is not the proposer, then the same heir again
        address heir = heirs[bound(who, 1, n - 2)];
        vm.prank(heir);
        summoningPass.approvePass(proposalId);

        vm.prank(heir);
        vm.expectRevert(SummoningPass.AlreadyApproved.selector);
        summoningPass.approvePass(proposalId);

        // The proposer's automatic approval cannot be repeated either
        vm.prank(heirs[0]);
        vm.expectRevert(SummoningPass.AlreadyApproved.selector);
        summoningPass.approvePass(proposalId);

        (,,,, uint256 approvals, bool executed) = summoningPass.getProposal(proposalId);
        assertEq(approvals, 2);
        assertFalse(executed);
    }
}
