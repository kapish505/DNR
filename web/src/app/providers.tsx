'use client'

import { PrivyProvider } from '@privy-io/react-auth'
import { WagmiProvider, createConfig } from '@privy-io/wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http } from 'viem'
import { chain, rpcUrl } from '@/lib/chain'
import { ReactNode } from 'react'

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

export function Providers({ children }: { children: ReactNode }) {
  if (!privyConfigured) return <SetupNotice />

  return (
    <PrivyProvider
      appId={privyAppId}
      config={{
        loginMethods: ['email'],
        embeddedWallets: {
          createOnLogin: 'users-without-wallets',
          noPromptOnSignature: true,
        },
        appearance: {
          theme: 'dark',
          accentColor: '#E8A33D',
          logo: '/logo.svg',
        },
      }}
    >
      <QueryClientProvider client={queryClient}>
        <WagmiProvider config={config}>{children}</WagmiProvider>
      </QueryClientProvider>
    </PrivyProvider>
  )
}
