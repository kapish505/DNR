import { useWaitForTransactionReceipt } from 'wagmi'
import type { Address } from 'viem'
import { dnrRegistryAbi } from '@/generated/abis'
import { useDnrWrite } from './useDnrWrite'

const REGISTRY = process.env.NEXT_PUBLIC_DNR_REGISTRY as Address | undefined
// Measured on Sepolia (2026-11-28): ~378k gas for a first index (cold storage). Fixed, so a lagging node's estimate cannot underprice it
const SET_INDEX_GAS_LIMIT = 800_000n

/**
 * Spec 12: after something is sealed, the owner points DnrRegistry at the token's new vault index
 * on IPFS, so the vault can be rebuilt from the chain and IPFS alone.
 */
export function useSetVaultIndex() {
  const write = useDnrWrite()
  const receipt = useWaitForTransactionReceipt({ hash: write.data })
  const setVaultIndex = (tokenId: bigint, cid: string | undefined) => {
    if (!REGISTRY || !cid) return false
    write.writeContract({ address: REGISTRY, abi: dnrRegistryAbi, functionName: 'setVaultIndex', args: [tokenId, cid], gas: SET_INDEX_GAS_LIMIT })
    return true
  }
  return { setVaultIndex, hash: write.data, error: write.error, isPending: write.isPending, isConfirming: receipt.isLoading, isSuccess: receipt.isSuccess }
}
