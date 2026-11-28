// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Spec 11: the bb-generated UltraHonk verifier for circuits/private_rules.
/// Public inputs, in order: commitment, requested scopes bitmask, requested audience, requested purpose.
interface IPrivateRulesVerifier {
    function verify(bytes calldata proof, bytes32[] calldata publicInputs) external view returns (bool);
}
