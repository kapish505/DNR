'use client'

import { PrivyProvider, usePrivy } from '@privy-io/react-auth'
import { WagmiProvider, createConfig } from '@privy-io/wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { ReactNode, useEffect, useRef } from 'react'
import { isOn } from '@config/features'

const config = createConfig({
  chains: [chain],
  transports: {
    [chain.id]: http(rpcUrl),
  },
})

const queryClient = new QueryClient()

const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID || ''
// Privy app IDs are long lowercase alphanumeric strings from the Privy dashboard
const privyConfigured = /^[a-z0-9]{20,}$/.test(privyAppId)

function SetupNotice() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="card max-w-lg">
        <h1 className="text-2xl font-semibold mb-3">Privy is not configured</h1>
        <p className="text-graveyard-muted mb-4">
          Email login and embedded wallets need a Privy app ID. Set{' '}
          <code className="text-bone">NEXT_PUBLIC_PRIVY_APP_ID</code> in{' '}
          <code className="text-bone">web/.env</code> to the app ID from your Privy dashboard, then
          restart the dev server.
        </p>
      </div>
    </main>
  )
}

/**
 * With `gasless` off, new embedded wallets need a little testnet ETH: ask the faucet once per
 * session after sign-in (the server tops up only empty wallets and rate-limits per user).
 * With `gasless` on, transactions are sponsored and the faucet is never called.
 */
function FaucetDrip() {
  const { ready, authenticated, user, getAccessToken } = usePrivy()
  const asked = useRef(false)
  useEffect(() => {
    if (isOn('gasless') || !ready || !authenticated || asked.current) return
    const embedded = user?.linkedAccounts.some((a) => a.type === 'wallet' && a.walletClientType === 'privy')
    if (!embedded) return // the wallet is still being created; this runs again when it appears
    asked.current = true
    getAccessToken()
      .then((token) =>
        token ? fetch('/api/faucet', { method: 'POST', headers: { authorization: `Bearer ${token}` } }) : undefined
      )
      .catch(() => {
        // Best effort: a user who already has gas, or is rate-limited, needs nothing
      })
  }, [ready, authenticated, user, getAccessToken])
  return null
}

export function Providers({ children }: { children: ReactNode }) {
  if (!privyConfigured) return <SetupNotice />

  return (
    <PrivyProvider
      appId={privyAppId}
      config={{
        loginMethods: ['email'],
        // Privy v3: createOnLogin is per chain family; showWalletUIs replaces noPromptOnSignature
        embeddedWallets: {
          ethereum: { createOnLogin: 'users-without-wallets' },
          showWalletUIs: false,
        },
        defaultChain: chain,
        supportedChains: [chain],
        appearance: {
          theme: 'dark',
          accentColor: '#E8A33D',
          logo: '/logo.svg',
        },
      }}
    >
      <FaucetDrip />
      <QueryClientProvider client={queryClient}>
        <WagmiProvider config={config}>{children}</WagmiProvider>
      </QueryClientProvider>
    </PrivyProvider>
  )
}
