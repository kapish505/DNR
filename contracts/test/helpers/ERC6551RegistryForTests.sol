// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC6551Registry} from "../../src/interfaces/IERC6551.sol";

/// Test-only registry producing accounts with the exact ERC-6551 reference layout
/// (creation code from github.com/erc6551/reference, src/lib/ERC6551BytecodeLib.sol, MIT).
/// On Sepolia the app uses the canonical registry at 0x000000006551c19487814612e58FE06813775758.
contract ERC6551RegistryForTests is IERC6551Registry {
    function _creationCode(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId)
        internal
        pure
        returns (bytes memory result)
    {
        assembly {
            result := mload(0x40)
            mstore(add(result, 0xb7), tokenId)
            mstore(add(result, 0x97), shr(96, shl(96, tokenContract)))
            mstore(add(result, 0x77), chainId)
            mstore(add(result, 0x57), salt)
            mstore(add(result, 0x37), 0x5af43d82803e903d91602b57fd5bf3)
            mstore(add(result, 0x28), implementation)
            mstore(add(result, 0x14), 0x3d60ad80600a3d3981f3363d3d373d3d3d363d73)
            mstore(result, 0xb7)
            mstore(0x40, add(result, 0xd7))
        }
    }

    function account(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId)
        public
        view
        returns (address)
    {
        bytes32 hash = keccak256(_creationCode(implementation, salt, chainId, tokenContract, tokenId));
        return address(uint160(uint256(keccak256(abi.encodePacked(bytes1(0xff), address(this), salt, hash)))));
    }

    function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId)
        external
        returns (address deployed)
    {
        deployed = account(implementation, salt, chainId, tokenContract, tokenId);
        if (deployed.code.length != 0) return deployed;
        bytes memory code = _creationCode(implementation, salt, chainId, tokenContract, tokenId);
        assembly {
            deployed := create2(0, add(code, 0x20), mload(code), salt)
        }
        if (deployed == address(0)) revert AccountCreationFailed();
        emit ERC6551AccountCreated(deployed, implementation, salt, chainId, tokenContract, tokenId);
    }
}
