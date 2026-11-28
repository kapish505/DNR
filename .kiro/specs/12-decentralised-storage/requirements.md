# Spec 12: Decentralised storage

## Introduction

As the owner, I want my sealed memories to survive the app's storage provider. Ciphertext is pinned to IPFS, the chain points at it, and the Supabase bucket is only a cache: the app keeps working if it is wiped. Behind the `ipfsStorage` flag.

## Design

- Pinning: Pinata's v3 upload API (`POST uploads.pinata.cloud/v3/files`, `network=public`), server side with `PINATA_JWT`. Reading: `PINATA_GATEWAY` if set, then `gateway.pinata.cloud`, then `ipfs.io` and `dweb.link` (measured: the last two answer 429 under load).
- Each token has a **vault index** on IPFS: a JSON document listing the CIDs of everything sealed for it (`memory:{scope}` with its manifest, `rules` for spec 11, `pq` for spec 15) and their hashes.
- **On chain**: `DnrRegistry.setVaultIndex(tokenId, cid)`, callable only by the token's owner while alive. After each seal the browser sends this one transaction (sponsored under `gasless`).
- Deviation from the original wording ("the CID is stored in the consent token"): the CID lives in a companion contract keyed by token, so ConsentToken did not need another redeploy. The guarantee is the same: only the owner can set it, and only while alive.
- Reads go to the cache first. On a miss they follow the chain's CID to the index, then fetch from IPFS, and refill the cache.
- Gateways are not trusted. A ciphertext must match the sha256 in its manifest, and the manifest must carry the seal signature of the token's original owner over that exact ciphertext (`dnr-seal|token|scope|vaultId|sha256|issuedAt`).
- With the flag off, storage is exactly as before (Supabase only).

## Properties

**P1**: with the cache empty, a sealed item is still read back from the chain and IPFS alone (unit test with Supabase unset; live e2e checks the index on IPFS and the on-chain pointer).
**P2**: content from a gateway that does not match its manifest, or whose manifest is not signed by the original owner, is refused.

## Deployed

DnrRegistry `0xAFfF96E7BB6cE2181c8a13BEAE9D0f1D54c69a50` (Sepolia, source-verified), shared with spec 13.

## Limits

- Between sealing and the owner's `setVaultIndex` transaction, only the cache knows the newest index. If the cache is wiped in that window, the last seal is lost until sealed again.
- Pinned content is public ciphertext. Its key stays in Kavach.
