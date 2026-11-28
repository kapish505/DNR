// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ConsentToken} from "../src/ConsentToken.sol";
import {SummoningPass} from "../src/SummoningPass.sol";
import {EstateAccount} from "../src/EstateAccount.sol";
import {IEAS} from "../src/interfaces/IEAS.sol";
import {IERC6551Account} from "../src/interfaces/IERC6551.sol";
import {ERC6551RegistryForTests} from "./helpers/ERC6551RegistryForTests.sol";

/// An heir that tries to withdraw twice by re-entering from its receive hook
contract GreedyHeir {
    EstateAccount public estate;
    bool public reentered;

    function setEstate(EstateAccount e) external {
        estate = e;
    }

    function pull() external {
        estate.withdraw();
    }

    receive() external payable {
        if (!reentered) {
            reentered = true;
            estate.withdraw(); // must not pay twice
        }
    }
}

/// Spec 9 (estate-wallet)
contract EstateWalletTest is Test {
    ConsentToken internal ct;
    SummoningPass internal sp;
    ERC6551RegistryForTests internal registry;
    EstateAccount internal impl;

    address internal owner = address(0xA11CE);
    address internal heir1 = address(0x1001);
    address internal heir2 = address(0x1002);
    address internal heir3 = address(0x1003);
    address internal company = address(0xC0);
    uint256 internal tokenId;
    EstateAccount internal estate;

    function setUp() public {
        ct = new ConsentToken(IEAS(address(0)), bytes32(0));
        registry = new ERC6551RegistryForTests();
        impl = new EstateAccount();
        sp = new SummoningPass(address(ct), address(registry), address(impl), address(0));
        tokenId = _mint([heir1, heir2, heir3]);
        estate = EstateAccount(payable(registry.createAccount(address(impl), bytes32(0), block.chainid, address(ct), tokenId)));
        vm.deal(company, 100 ether);
    }

    function _mint(address[3] memory hs) internal returns (uint256 id) {
        address[] memory heirs = new address[](3);
        (heirs[0], heirs[1], heirs[2]) = (hs[0], hs[1], hs[2]);
        string[] memory scopes = new string[](1);
        scopes[0] = "text";
        vm.prank(owner);
        id = ct.mint(scopes, ConsentToken.Audience.ANYONE, ConsentToken.Purpose.COMMERCIAL, block.timestamp + 365 days, heirs, 2, 60);
    }

    function _die() internal {
        vm.warp(block.timestamp + 61);
        vm.prank(heir1);
        ct.attestDeath(tokenId);
        vm.prank(heir2);
        ct.attestDeath(tokenId);
    }

    function _propose(ConsentToken.Purpose purpose) internal returns (uint256 proposalId) {
        string[] memory scopes = new string[](1);
        scopes[0] = "text";
        vm.prank(heir1);
        proposalId = sp.proposePass(tokenId, company, block.timestamp + 7 days, scopes, ConsentToken.Audience.ANYONE, purpose);
    }

    function _setShares(uint16 a, uint16 b, uint16 c) internal {
        address[] memory hs = new address[](3);
        (hs[0], hs[1], hs[2]) = (heir1, heir2, heir3);
        uint16[] memory bps = new uint16[](3);
        (bps[0], bps[1], bps[2]) = (a, b, c);
        vm.prank(owner);
        estate.setShares(hs, bps);
    }

    // ---------------------------------------------------------------- ERC-6551 basics

    function test_EstateIsBoundToTheToken() public view {
        (uint256 chainId, address tokenContract, uint256 id) = estate.token();
        assertEq(chainId, block.chainid);
        assertEq(tokenContract, address(ct));
        assertEq(id, tokenId);
        assertEq(sp.estateOf(tokenId), address(estate));
        assertTrue(estate.supportsInterface(type(IERC6551Account).interfaceId));
        assertEq(estate.isValidSigner(owner, ""), IERC6551Account.isValidSigner.selector);
        assertEq(estate.isValidSigner(heir1, ""), bytes4(0));
    }

    function test_NobodySignsForTheDead() public {
        _die();
        assertEq(estate.isValidSigner(owner, ""), bytes4(0));
    }

    // ---------------------------------------------------------------- the full fee path

    function test_CommercialPassPaysTheEstateAndHeirsSplitIt() public {
        vm.prank(owner);
        estate.setMinimumFee(1 ether);
        _setShares(5000, 3000, 2000);
        _die();

        uint256 proposalId = _propose(ConsentToken.Purpose.COMMERCIAL);
        vm.prank(heir2);
        vm.expectRevert(abi.encodeWithSelector(SummoningPass.FeeNotPaid.selector, 1 ether));
        sp.approvePass(proposalId); // quorum, but no fee yet

        vm.prank(company);
        sp.payPassFee{value: 1 ether}(proposalId);
        vm.prank(heir2);
        sp.approvePass(proposalId);

        assertEq(address(estate).balance, 1 ether);
        assertEq(sp.passesOf(tokenId, company).length, 1);

        vm.prank(heir1);
        estate.withdraw();
        vm.prank(heir2);
        estate.withdraw();
        vm.prank(heir3);
        estate.withdraw();
        assertEq(heir1.balance, 0.5 ether);
        assertEq(heir2.balance, 0.3 ether);
        assertEq(heir3.balance, 0.2 ether);

        vm.prank(heir1);
        vm.expectRevert(EstateAccount.NothingToWithdraw.selector);
        estate.withdraw();
    }

    function test_EqualSplitWhenNoSharesSet() public {
        _die();
        vm.deal(address(estate), 3 ether);
        assertEq(estate.releasable(heir1), 1 ether);
        assertEq(estate.releasable(heir3), 1 ether);
    }

    // ---------------------------------------------------------------- P3: private is free

    function test_PrivatePassRefusesMoneyAndIsFree() public {
        vm.prank(owner);
        estate.setMinimumFee(1 ether);
        _die();
        uint256 proposalId = _propose(ConsentToken.Purpose.PRIVATE);

        vm.prank(company);
        vm.expectRevert(SummoningPass.PrivatePassIsFree.selector);
        sp.payPassFee{value: 1 ether}(proposalId);

        vm.prank(heir2);
        sp.approvePass(proposalId);
        assertEq(address(estate).balance, 0);
        assertEq(sp.passesOf(tokenId, company).length, 1);
    }

    // ---------------------------------------------------------------- owner rules

    function test_SharesAndFeesOnlyByOwnerWhileAlive() public {
        address[] memory hs = new address[](1);
        hs[0] = heir1;
        uint16[] memory bps = new uint16[](1);
        bps[0] = 10_000;

        vm.prank(heir1);
        vm.expectRevert(EstateAccount.OnlyOwnerWhileAlive.selector);
        estate.setShares(hs, bps);

        _die();
        vm.prank(owner);
        vm.expectRevert(EstateAccount.OnlyOwnerWhileAlive.selector);
        estate.setMinimumFee(1);
    }

    function test_SharesMustBeHeirsAndTotal10000() public {
        address[] memory hs = new address[](2);
        (hs[0], hs[1]) = (heir1, company); // company is not an heir
        uint16[] memory bps = new uint16[](2);
        (bps[0], bps[1]) = (5000, 5000);
        vm.prank(owner);
        vm.expectRevert(EstateAccount.InvalidShares.selector);
        estate.setShares(hs, bps);

        (hs[0], hs[1]) = (heir1, heir2);
        (bps[0], bps[1]) = (5000, 4999);
        vm.prank(owner);
        vm.expectRevert(EstateAccount.InvalidShares.selector);
        estate.setShares(hs, bps);
    }

    function test_NoWithdrawalWhileAlive() public {
        vm.deal(address(estate), 1 ether);
        assertEq(estate.releasable(heir1), 0);
        vm.prank(heir1);
        vm.expectRevert(EstateAccount.NotDeceased.selector);
        estate.withdraw();
    }

    function test_RefundOnlyAfterProposalLapses() public {
        vm.prank(owner);
        estate.setMinimumFee(1 ether);
        _die();
        uint256 proposalId = _propose(ConsentToken.Purpose.COMMERCIAL);
        vm.prank(company);
        sp.payPassFee{value: 1 ether}(proposalId);

        vm.prank(company);
        vm.expectRevert(SummoningPass.NotRefundable.selector);
        sp.refundPassFee(proposalId);

        vm.warp(block.timestamp + 8 days);
        uint256 before = company.balance;
        vm.prank(company);
        sp.refundPassFee(proposalId);
        assertEq(company.balance, before + 1 ether);
    }

    // ---------------------------------------------------------------- P2: isolation

    function test_ReentrancyCannotTakeMoreThanAShare() public {
        GreedyHeir greedy = new GreedyHeir();
        greedy.setEstate(estate);
        // A fresh token whose heirs include the greedy contract
        tokenId = _mint([address(greedy), heir2, heir3]);
        estate = EstateAccount(payable(registry.createAccount(address(impl), bytes32(0), block.chainid, address(ct), tokenId)));
        greedy.setEstate(estate);
        vm.warp(block.timestamp + 61);
        vm.prank(heir2);
        ct.attestDeath(tokenId);
        vm.prank(heir3);
        ct.attestDeath(tokenId);
        vm.deal(address(estate), 3 ether);

        vm.expectRevert(EstateAccount.TransferFailed.selector);
        greedy.pull(); // the re-entry hits the guard, so the whole withdrawal fails
        assertEq(address(greedy).balance, 0);

        // The others are unaffected
        vm.prank(heir2);
        estate.withdraw();
        assertEq(heir2.balance, 1 ether);
    }

    // ---------------------------------------------------------------- P1: conservation

    function testFuzz_NeverPaysOutMoreThanReceived(uint96 f1, uint96 f2, uint16 aSeed, uint16 bSeed, uint8 order) public {
        uint16 a = uint16(bound(aSeed, 1, 9_998));
        uint16 b = uint16(bound(bSeed, 1, 9_999 - a));
        _setShares(a, b, 10_000 - a - b);
        _die();

        uint256 received = uint256(f1) + uint256(f2);
        vm.deal(address(this), received);
        (bool ok,) = address(estate).call{value: f1}("");
        assertTrue(ok);

        address[3] memory hs = [heir1, heir2, heir3];
        // Some heirs withdraw between the two fees, in a random order
        for (uint256 i = 0; i < 3; i++) {
            address h = hs[(i + order) % 3];
            if (estate.releasable(h) > 0 && (order >> i) & 1 == 1) {
                vm.prank(h);
                estate.withdraw();
            }
        }
        (ok,) = address(estate).call{value: f2}("");
        assertTrue(ok);
        for (uint256 i = 0; i < 3; i++) {
            if (estate.releasable(hs[i]) > 0) {
                vm.prank(hs[i]);
                estate.withdraw();
            }
        }

        assertLe(estate.totalReleased(), received, "paid out more than received");
        assertLe(heir1.balance, (received * a) / 10_000);
        assertLe(heir2.balance, (received * b) / 10_000);
        assertLe(heir3.balance, (received * (10_000 - a - b)) / 10_000);
        assertEq(heir1.balance + heir2.balance + heir3.balance + address(estate).balance, received);
    }
}
