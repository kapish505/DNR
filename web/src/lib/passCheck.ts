import { createPublicClient, http, type Address, zeroAddress } from 'viem'
import { chain, rpcUrl, secondaryRpcUrl } from '@/lib/chain'
import { summoningPassAbi } from '@/generated/abis'

/** Pass validity as the séance and the voice service check it (moved from the séance route, unchanged) */

const publicClient = createPublicClient({
  chain,
  transport: http(rpcUrl),
})

const secondaryClient = createPublicClient({ chain, transport: http(secondaryRpcUrl) })

type PassRead = { ok: false } | { ok: true; valid: boolean; grantee: Address | null; scopes: readonly string[] }

/** Validity and grantee in ONE multicall, so a single node answers both. grantee null = pass not seen. */
async function readPass(client: typeof publicClient, passId: bigint): Promise<PassRead> {
  const address = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address
  try {
    const [isValid, details] = await client.multicall({
      contracts: [
        { address, abi: summoningPassAbi, functionName: 'isValid', args: [passId] },
        { address, abi: summoningPassAbi, functionName: 'getPassDetails', args: [passId] },
      ],
    })
    if (isValid.status !== 'success' || details.status !== 'success') return { ok: false }
    const grantee = details.result[1]
    return { ok: true, valid: isValid.result, grantee: grantee === zeroAddress ? null : grantee, scopes: details.result[3] }
  } catch {
    return { ok: false }
  }
}

/**
 * Revocation must win, even when an RPC node is a block behind. So two independent providers
 * are asked, and:
 * - a provider that knows the pass and says it is not valid (revoked, expired) ends it at once;
 * - the pass is valid only if both say valid (or one says valid and the other could not be read);
 * - a pass one provider has not seen yet (minted seconds ago) gets a brief retry when allowed.
 */
export async function verifyPass(
  passId: string,
  opts: { retryIfInvalid?: boolean; confirmInvalid?: boolean } = {}
): Promise<{ valid: boolean; grantee?: Address; scopes?: readonly string[] }> {
  const attempts = opts.retryIfInvalid ? 4 : opts.confirmInvalid ? 2 : 1
  const delay = opts.retryIfInvalid ? 2_000 : 1_000
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, delay))
    const reads = await Promise.all([readPass(publicClient, BigInt(passId)), readPass(secondaryClient, BigInt(passId))])
    const answered = reads.filter((r): r is Extract<PassRead, { ok: true }> => r.ok)

    if (answered.some((r) => r.grantee && !r.valid)) return { valid: false } // revoked or expired: final
    const valid = answered.filter((r) => r.valid && r.grantee)
    if (answered.length > 0 && valid.length === answered.length) {
      const grantees = new Set(valid.map((r) => r.grantee!.toLowerCase()))
      // Scopes come from the same reads that agreed the pass is valid (a separate read could hit a stale node)
      if (grantees.size === 1) return { valid: true, grantee: valid[0].grantee!, scopes: valid[0].scopes }
    }
    // Not seen yet by one provider, or no provider answered: maybe retry
  }
  return { valid: false }
}
