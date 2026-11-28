# Spec 15: Post-quantum consent signature — Design (done)

## Deviation from the plan, on purpose

The plan stores the bundle's hash **in the consent token**. That needs a contract change, a redeploy and a reset demo. Instead the owner **anchors the hash with an EAS attestation** under DNR's schema `uint256 tokenId,bytes32 bundleHash` (UID `0x962f2621dc905df66030d4fc46ba3bb82050dc6cdf010f594409a5db437ac8be`, registered on Sepolia 2026-11-27). The guarantee is the same: on chain, public, signed by the owner's wallet, and revocable by them. Only an anchor made by the token's **original minter** counts, read from the mint `Transfer`, because after death the token sits with `ESTATE_CUSTODY`.

## Pieces

- `web/src/lib/pq.ts`: the canonical document (sorted keys, lowercase addresses, decimal strings), key derivation (`keccak256(wallet signature of PQ_KEY_MESSAGE)` → `ml_dsa65.keygen(seed)`), `signDocument`, `bundleHash`, `verifyBundle` (signature, anchored hash, matches today's rules, each with a reason).
- `web/src/lib/pqChain.ts`: `readOnchainDocument` (one multicall), `originalOwner` (the mint event), `findAnchor` (EAS `Attested` logs by schema and attester, newest unrevoked first, data must name this token).
- `web/src/app/api/pq/route.ts`: POST stores a bundle at `pq/{hash}.json` in Supabase, only if its ML-DSA signature verifies (≤ 20 KB). GET returns it by hash.
- `PqConsentPanel` (record page, owner while alive, flag `pqConsent`): derive, sign, store, then EAS `attest` (sponsored under the allowlist's EAS-schema rule).
- `/verify/[tokenId]` (public, no flag): runs every check in the browser. AC6: if the rules changed after signing, it says so.

## Tests

- Unit `web/src/lib/__tests__/pq.test.ts` (5): the same wallet gives the same key (P3); signed, anchored and unchanged verifies (P1); flipping a byte of the signature, key or document breaks it (P2); changed rules and a wrong anchor are named; canonical JSON ignores key order.
- e2e `web/tests/pq-consent.spec.ts`, live on Sepolia, flag on: sign, store (a tampered bundle is refused), anchor on EAS, and the public page shows "Signature holds".

- MCP `verify_pq_consent` (`mcp-server/src/pq.ts`): the same checks for AI apps. Live check on Sepolia token 2: `verified`.

## Not done
- Storing bundles on IPFS (spec 12) instead of Supabase: waits for a Pinata key.
