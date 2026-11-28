// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice The part of the Ethereum Attestation Service that DNR reads.
/// Struct layout from ethereum-attestation-service/eas-contracts (Common.sol).
struct Attestation {
    bytes32 uid;
    bytes32 schema;
    uint64 time;
    uint64 expirationTime;
    uint64 revocationTime;
    bytes32 refUID;
    address recipient;
    address attester;
    bool revocable;
    bytes data;
}

interface IEAS {
    function getAttestation(bytes32 uid) external view returns (Attestation memory);
}
