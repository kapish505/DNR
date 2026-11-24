import { NextRequest, NextResponse } from 'next/server'
import { createPublicClient, createWalletClient, http, parseEther, Address } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { chain, rpcUrl, txUrl } from '@/lib/chain'
import { PrivyClient } from '@privy-io/server-auth'
import { getKv, KvNotConfiguredError } from '@/lib/kv'

const isSet = (v?: string) => !!v && !v.startsWith('your-') && !/^0x0+$/.test(v)

// Created per process on first use, so a missing secret never breaks the build
let privyClient: PrivyClient | null = null

export async function POST(req: NextRequest) {
  try {
    const missing = [
      !isSet(process.env.NEXT_PUBLIC_PRIVY_APP_ID) && 'NEXT_PUBLIC_PRIVY_APP_ID',
      !isSet(process.env.PRIVY_APP_SECRET) && 'PRIVY_APP_SECRET',
      !isSet(process.env.FAUCET_PRIVATE_KEY) && 'FAUCET_PRIVATE_KEY',
    ].filter(Boolean)
    if (missing.length) {
      return NextResponse.json(
        {
          error: 'faucet_not_configured',
          message: `Faucet not configured: set ${missing.join(', ')}`,
        },
        { status: 503 }
      )
    }
    privyClient ??= new PrivyClient(
      process.env.NEXT_PUBLIC_PRIVY_APP_ID!,
      process.env.PRIVY_APP_SECRET!
    )

    // Verify Privy access token from Authorization header
    const authHeader = req.headers.get('authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'unauthorized', message: 'Missing authorization header' },
        { status: 401 }
      )
    }

    const token = authHeader.slice(7)

    let verifiedClaims
    try {
      verifiedClaims = await privyClient.verifyAuthToken(token)
    } catch (error) {
      return NextResponse.json(
        {
          error: 'invalid_token',
          message: 'Failed to verify Privy auth token',
        },
        { status: 401 }
      )
    }

    const privyUserId = verifiedClaims.userId

    // Lookup user's embedded wallet server-side (NEVER trust body address)
    const user = await privyClient.getUser(privyUserId)
    const embeddedWallet = user.linkedAccounts.find(
      (account) => account.type === 'wallet' && account.walletClientType === 'privy'
    )

    if (!embeddedWallet || embeddedWallet.type !== 'wallet') {
      return NextResponse.json(
        {
          error: 'no_embedded_wallet',
          message: 'User has no Privy embedded wallet',
        },
        { status: 400 }
      )
    }

    const address = embeddedWallet.address

    // Rate limit: once per Privy user per N hours, reserved atomically in the shared store
    const rateLimitHours = Math.max(1, parseInt(process.env.FAUCET_RATE_LIMIT_HOURS || '1'))
    const kv = getKv()
    const rateKey = `dnr:faucet:${privyUserId}`
    if (!(await kv.setIfAbsent(rateKey, rateLimitHours * 3600))) {
      return NextResponse.json(
        {
          error: 'rate_limited',
          message: `Faucet can only be used once per ${rateLimitHours} hour(s)`,
        },
        { status: 429 }
      )
    }

    // Release the reservation if nothing ends up being sent
    try {
      // Check balance
      const publicClient = createPublicClient({
        chain,
        transport: http(rpcUrl),
      })

      const balance = await publicClient.getBalance({
        address: address as Address,
      })
      const threshold = parseEther('0.002')

      if (balance >= threshold) {
        await kv.del(rateKey)
        return NextResponse.json(
          {
            error: 'balance_sufficient',
            message: 'Your balance is already sufficient',
            balance: balance.toString(),
          },
          { status: 400 }
        )
      }

      // Drip testnet ETH
      const account = privateKeyToAccount(process.env.FAUCET_PRIVATE_KEY as `0x${string}`)
      const walletClient = createWalletClient({
        account,
        chain,
        transport: http(rpcUrl),
      })

      const dripAmount = parseEther(process.env.FAUCET_DRIP_AMOUNT || '0.01')

      const hash = await walletClient.sendTransaction({
        to: address as Address,
        value: dripAmount,
      })

      console.log(
        `[Faucet] ${dripAmount.toString()} wei → ${address} (user: ${privyUserId}, tx: ${hash})`
      )

      return NextResponse.json({
        success: true,
        tx: hash,
        amount: dripAmount.toString(),
        address,
        explorerUrl: txUrl(hash),
      })
    } catch (dripError) {
      await kv.del(rateKey)
      throw dripError
    }
  } catch (error) {
    if (error instanceof KvNotConfiguredError) {
      return NextResponse.json(
        { error: 'store_not_configured', message: error.message },
        { status: 503 }
      )
    }
    console.error('[Faucet] Error:', error)
    return NextResponse.json(
      {
        error: 'faucet_failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    )
  }
}
