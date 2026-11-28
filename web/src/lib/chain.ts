import { sepolia } from 'viem/chains'

/** The single chain the app runs on. Change it here and nowhere else. */
export const chain = sepolia

/** Primary RPC. Falls back to a public endpoint when unset. */
export const rpcUrl =
  process.env.NEXT_PUBLIC_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'

/**
 * Independent second RPC, used where two sources must agree (the séance pass check).
 * Must be a different provider from rpcUrl. (dRPC's free plan dropped Sepolia on 2026-11-28.)
 */
export const secondaryRpcUrl =
  process.env.NEXT_PUBLIC_RPC_URL_SECONDARY || 'https://sepolia.gateway.tenderly.co'

/**
 * Event history (audit log, counters, demo). Many free RPCs prune old logs or cap
 * eth_getLogs to 50-100 blocks; Tenderly's public gateway serves full ranges.
 */
export const logsRpcUrl =
  process.env.NEXT_PUBLIC_LOGS_RPC_URL || 'https://sepolia.gateway.tenderly.co'

export const explorerUrl = chain.blockExplorers.default.url

export const txUrl = (hash: string) => `${explorerUrl}/tx/${hash}`

export const addressUrl = (address: string) => `${explorerUrl}/address/${address}`
