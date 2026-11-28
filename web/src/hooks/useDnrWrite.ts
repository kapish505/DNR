'use client'

import { useCallback, useState } from 'react'
import { useWriteContract } from 'wagmi'
import { useSendTransaction } from '@privy-io/react-auth'
import { encodeFunctionData, type Abi, type Address, type Hex } from 'viem'
import { isOn } from '@config/features'
import { chain } from '@/lib/chain'
import { dnrSponsorConfig, sponsorRules, sponsorable } from '@/lib/sponsorship'

interface DnrCall {
  address: Address
  abi: Abi | readonly unknown[]
  functionName: string
  args?: readonly unknown[]
  gas?: bigint
  value?: bigint
  /** Estate accounts this call may act on (spec 9), so they can be sponsored */
  estates?: readonly string[]
}

/**
 * One way to send DNR transactions, used by every action hook.
 * - `gasless` off: wagmi writeContract, the user's wallet pays (exactly as before spec 6).
 * - `gasless` on: Privy native gas sponsorship (EIP-7702, `sponsor: true`), only for
 *   allowlisted DNR actions. Same return shape either way, so pages do not change.
 */
export function useDnrWrite() {
  const wagmi = useWriteContract()
  const { sendTransaction } = useSendTransaction()
  const [sponsored, setSponsored] = useState<{ hash?: Hex; error: Error | null; isPending: boolean }>({
    error: null,
    isPending: false,
  })
  const gasless = isOn('gasless')

  const writeContract = useCallback(
    (call: DnrCall) => {
      if (!gasless) {
        const { estates: _estates, ...wagmiCall } = call
        wagmi.writeContract(wagmiCall as Parameters<typeof wagmi.writeContract>[0])
        return
      }
      const allowed = sponsorable(call, sponsorRules(dnrSponsorConfig(call.estates)))
      if (!allowed.ok) {
        setSponsored({ error: new Error(allowed.reason), isPending: false })
        return
      }
      setSponsored({ error: null, isPending: true })
      const data = encodeFunctionData({ abi: call.abi as Abi, functionName: call.functionName, args: call.args ?? [] })
      sendTransaction(
        {
          to: call.address,
          data,
          chainId: chain.id,
          ...(call.gas ? { gasLimit: call.gas } : {}),
          ...(call.value ? { value: call.value } : {}),
        },
        { sponsor: true, uiOptions: { showWalletUIs: false } }
      )
        .then(({ hash }) => setSponsored({ hash, error: null, isPending: false }))
        .catch((error: unknown) =>
          setSponsored({ error: error instanceof Error ? error : new Error(String(error)), isPending: false })
        )
    },
    [gasless, wagmi, sendTransaction]
  )

  return gasless
    ? { writeContract, data: sponsored.hash, error: sponsored.error, isPending: sponsored.isPending }
    : { writeContract, data: wagmi.data, error: wagmi.error, isPending: wagmi.isPending }
}
