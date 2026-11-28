// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC6551Account} from "./interfaces/IERC6551.sol";
import {ConsentToken} from "./ConsentToken.sol";

/// @title EstateAccount
/// @notice Spec 9: the ERC-6551 token-bound account of a consent token ("the estate").
/// Commercial pass fees are paid here. Heirs withdraw their shares (pull payment).
/// @dev Deliberately has NO general `execute`: after death the token is held by
/// ESTATE_CUSTODY, which nobody controls, so a standard account would lock the estate.
/// Funds leave only through `withdraw` under the share rules, and only once DECEASED.
/// OpenZeppelin v5 removed PaymentSplitter; the splitter here is in-house.
contract EstateAccount is IERC165, IERC6551Account, ReentrancyGuard {
    uint16 public constant TOTAL_BPS = 10_000;

    error OnlyOwnerWhileAlive();
    error NotDeceased();
    error InvalidShares();
    error NothingToWithdraw();
    error TransferFailed();

    event FeeReceived(address indexed from, uint256 amount);
    event SharesSet(address[] heirs, uint16[] bps);
    event MinimumFeeSet(uint256 fee);
    event Withdrawn(address indexed heir, uint256 amount);

    uint256 private _state;
    address[] private _shareHeirs;
    mapping(address => uint16) private _shareBps;
    uint256 public minimumFee;
    uint256 public totalReleased;
    mapping(address => uint256) public released;

    receive() external payable {
        emit FeeReceived(msg.sender, msg.value);
    }

    // ---------------------------------------------------------------- ERC-6551

    /// @notice The bound token, read from this account's bytecode footer (ERC-6551 reference layout)
    function token() public view returns (uint256 chainId, address tokenContract, uint256 tokenId) {
        bytes memory footer = new bytes(0x60);
        assembly {
            extcodecopy(address(), add(footer, 0x20), 0x4d, 0x60)
        }
        return abi.decode(footer, (uint256, address, uint256));
    }

    function state() external view returns (uint256) {
        return _state;
    }

    /// @notice Only the living owner can sign for the estate; after death, nobody can
    function isValidSigner(address signer, bytes calldata) external view returns (bytes4) {
        (ConsentToken ct, uint256 id) = _consent();
        if (_alive(ct, id) && signer == ct.ownerOf(id)) return IERC6551Account.isValidSigner.selector;
        return bytes4(0);
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IERC165).interfaceId || interfaceId == type(IERC6551Account).interfaceId;
    }

    // ---------------------------------------------------------------- owner, while alive

    /// @notice Set each heir's share in basis points (total 10,000). Fixed once the owner dies.
    function setShares(address[] calldata heirs, uint16[] calldata bps) external {
        (ConsentToken ct, uint256 id) = _onlyOwnerWhileAlive();
        if (heirs.length == 0 || heirs.length != bps.length) revert InvalidShares();

        for (uint256 i = 0; i < _shareHeirs.length; i++) delete _shareBps[_shareHeirs[i]];
        uint256 sum;
        for (uint256 i = 0; i < heirs.length; i++) {
            if (!ct.isHeir(id, heirs[i]) || _shareBps[heirs[i]] != 0 || bps[i] == 0) revert InvalidShares();
            _shareBps[heirs[i]] = bps[i];
            sum += bps[i];
        }
        if (sum != TOTAL_BPS) revert InvalidShares();
        _shareHeirs = heirs;
        _state++;
        emit SharesSet(heirs, bps);
    }

    /// @notice The least a commercial pass must pay this estate
    function setMinimumFee(uint256 fee) external {
        _onlyOwnerWhileAlive();
        minimumFee = fee;
        _state++;
        emit MinimumFeeSet(fee);
    }

    // ---------------------------------------------------------------- heirs, after death

    /// @notice Share in basis points. Explicit shares apply if every named heir is still an heir;
    /// otherwise (none set, or the heir list changed after) the estate splits equally.
    function shareOf(address heir) public view returns (uint256) {
        (ConsentToken ct, uint256 id) = _consent();
        if (!ct.isHeir(id, heir)) return 0;
        if (_sharesStillValid(ct, id)) return _shareBps[heir];
        (,, address[] memory heirs,,) = ct.getHeartbeatConfig(id);
        return TOTAL_BPS / heirs.length;
    }

    function releasable(address heir) public view returns (uint256) {
        (ConsentToken ct, uint256 id) = _consent();
        if (_alive(ct, id)) return 0;
        if (!ct.isHeir(id, heir)) return 0;
        uint256 totalReceived = address(this).balance + totalReleased;
        uint256 due;
        if (_sharesStillValid(ct, id)) {
            due = (totalReceived * _shareBps[heir]) / TOTAL_BPS;
        } else {
            // Equal split of the amount itself, not of rounded basis points: 10,000 / 3 bps
            // would strand 0.01% of every fee here forever
            (,, address[] memory heirs,,) = ct.getHeartbeatConfig(id);
            due = totalReceived / heirs.length;
        }
        return due - released[heir];
    }

    /// @notice Pull your share. Checks-effects-interactions plus a reentrancy guard.
    function withdraw() external nonReentrant {
        (ConsentToken ct, uint256 id) = _consent();
        if (_alive(ct, id)) revert NotDeceased();
        uint256 amount = releasable(msg.sender);
        if (amount == 0) revert NothingToWithdraw();

        released[msg.sender] += amount;
        totalReleased += amount;
        _state++;

        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    function shareHeirs() external view returns (address[] memory) {
        return _shareHeirs;
    }

    // ---------------------------------------------------------------- internals

    function _consent() private view returns (ConsentToken ct, uint256 id) {
        (, address tokenContract, uint256 tokenId) = token();
        return (ConsentToken(tokenContract), tokenId);
    }

    function _alive(ConsentToken ct, uint256 id) private view returns (bool) {
        (,,,, ConsentToken.State s) = ct.getConsentRules(id);
        return s == ConsentToken.State.ALIVE;
    }

    function _onlyOwnerWhileAlive() private view returns (ConsentToken ct, uint256 id) {
        (ct, id) = _consent();
        if (!_alive(ct, id) || msg.sender != ct.ownerOf(id)) revert OnlyOwnerWhileAlive();
    }

    function _sharesStillValid(ConsentToken ct, uint256 id) private view returns (bool) {
        if (_shareHeirs.length == 0) return false;
        for (uint256 i = 0; i < _shareHeirs.length; i++) {
            if (!ct.isHeir(id, _shareHeirs[i])) return false;
        }
        return true;
    }
}
