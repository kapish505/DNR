/**
 * Turns any error (contract revert, wallet, API code, network) into one short
 * sentence a visitor can act on: what happened, a little mischief, what to do next.
 * Never shows raw RPC dumps.
 */

// Contract custom errors (ConsentToken, SummoningPass)
const CONTRACT: Record<string, string> = {
  TokenLocked: 'This record is bound to its owner while they live. It cannot be handed to anyone else.',
  UnauthorizedHeir: 'Only the heirs named in this record can do that. The others may only watch.',
  HeartbeatNotMissed: 'They checked in recently, so nobody can declare them dead yet. Patience; they are very much alive.',
  AlreadyAttestedByThisHeir: 'Your candle is already lit. Waiting on the other heirs.',
  TokenNotAlive: 'This person has already passed. Their rules are sealed and can no longer change.',
  TokenNotDeceased: 'They are still alive. Passes can only be granted after the heirs confirm a death.',
  OnlyOwnerCanHeartbeat: 'Only the person themselves can check in. No proxy heartbeats.',
  InvalidHeirThreshold: 'Pick how many heirs must agree: at least 1, at most the number you named.',
  InvalidExpiry: 'That date is already in the past. Choose a day that has not happened yet.',
  EmptyScopes: 'Choose at least one thing an AI may use.',
  ConsentRulesViolated: 'That asks for more than they agreed to while alive. Narrow the pass to what their rules allow.',
  PassNonTransferable: 'Passes are personal. They cannot be handed to someone else.',
  PassDoesNotExist: 'No pass with that number was ever issued. Check the link.',
  AlreadyApproved: 'You already agreed to this pass. Waiting on the other heirs.',
  AlreadyRevoked: 'That candle is already out. The pass was revoked earlier.',
  ConsentRefused: 'They said Do Not Resurrect. No pass can be granted, by anyone, ever.',
  GranteeMustBeHeir: 'Their rules say family only, so the pass can only go to one of the named heirs.',
  InsufficientApprovals: 'Not enough heirs have agreed to this pass yet.',
  InvalidHeir: 'Heirs must be real addresses, each named once, and not you.',
  InvalidInterval: 'The check-in window must be at least a minute.',
  OnlyOwner: 'Only the person this record belongs to can do that.',
  ProposalAlreadyExecuted: 'This pass was already granted. Nothing left to approve.',
  ProposalNotFound: 'No proposal with that number exists.',
  TooManyHeirs: 'Ten heirs at most. Even the dead need a short guest list.',
}

// Error codes returned by this app's API routes
const API: Record<string, string> = {
  pass_invalid: 'This pass was revoked or has expired. The candle is out.',
  scope_not_in_pass: 'This pass does not open that part of the vault.',
  scope_missing: 'This pass does not allow conversation, only other things.',
  unauthorized_grantee: 'This pass was given to a different wallet. Sign in as the person it was granted to.',
  grantee_mismatch: 'This pass was given to a different wallet. Sign in as the person it was granted to.',
  not_found: 'Nothing was sealed here. The vault is empty for this pass.',
  token_not_found: 'No such record exists. Check the number.',
  token_not_alive: 'Memories can only be sealed while their owner is alive.',
  unauthorized: 'Only the owner of this record can seal memories into it.',
  invalid_nonce: 'That request went stale. Try once more.',
  invalid_challenge: 'That signature went stale. Try once more.',
  timestamp_expired: 'That signature went stale. Try once more.',
  session_invalid: 'The séance timed out. Refresh to light the candle again.',
  session_mismatch: 'The séance timed out. Refresh to light the candle again.',
  persona_not_configured: 'The medium has not arrived yet: this deployment has no persona model configured.',
  persona_busy: 'The medium is overwhelmed with callers. Give it a minute, then speak again.',
  persona_error: 'The medium lost the thread. Ask again.',
  vault_not_configured: 'The vault has not been built on this deployment yet, so memories cannot be stored.',
  store_not_configured: 'This deployment is missing its shared store. Nothing is wrong with your record.',
  rate_limited: 'Easy now. The faucet already gave you gas this hour.',
  invalid_token: 'Your sign-in expired. Sign in again.',
  faucet_failed: 'The faucet coughed and gave nothing. Try again shortly.',
  faucet_not_configured: 'The gas faucet is closed on this deployment. Add some Sepolia ETH yourself.',
  balance_sufficient: 'Your wallet already has enough gas.',
  no_embedded_wallet: 'Your wallet is still being conjured. Wait a few seconds and try again.',
}

type AnyError = {
  name?: string
  code?: string | number
  status?: number
  message?: string
  shortMessage?: string
  cause?: unknown
}

function textOf(error: AnyError): string {
  const parts: string[] = []
  let e: unknown = error
  for (let depth = 0; e && depth < 5; depth++) {
    const x = e as AnyError
    parts.push(String(x.name ?? ''), String(x.shortMessage ?? ''), String(x.message ?? ''))
    e = x.cause
  }
  return parts.join(' ')
}

export function friendlyError(error: unknown, fallback = 'Something went bump. Try again.'): string {
  if (!error) return fallback
  if (typeof error === 'string') return API[error] ?? error

  const err = error as AnyError
  if (typeof err.code === 'string' && API[err.code]) return API[err.code]

  const text = textOf(err)

  for (const [name, message] of Object.entries(CONTRACT)) {
    if (text.includes(name)) return message
  }

  if (/user rejected|user denied|rejected the request|cancell?ed by user|code[:= ]+4001/i.test(text))
    return 'You pulled your hand back from the planchette. Nothing was signed; try again when ready.'
  if (/insufficient funds|exceeds the balance|gas required exceeds/i.test(text))
    return 'Your wallet is out of gas money. Wait a moment for the faucet, or add some Sepolia ETH.'
  if (err.status === 429 || /\b429\b|rate.?limit|too many requests/i.test(text))
    return 'Too many spirits on the line at once. Wait a few seconds and try again.'
  if (/failed to fetch|network ?error|fetch failed|timed? ?out|ECONNRESET|HTTP request failed/i.test(text))
    return 'The line to the other side went dead. Check your connection and try again.'
  if (/integrity check/i.test(text)) return 'The sealed memories look tampered with, so they were not opened.'
  if (/Kavach|key shards|access ?denied/i.test(text))
    return 'The keeper of the keys said no. This pass cannot open the vault right now.'

  // Short, human messages written by this app pass through; long technical dumps do not
  const own = err.message ?? ''
  if (own && own.length <= 120 && !/0x[0-9a-f]{8}|Request Arguments|Contract Call|viem|HTTP \d{3}/i.test(own)) return own
  return fallback
}

/** @deprecated use friendlyError */
export const formatError = (error: unknown) => friendlyError(error, 'The transaction did not go through. Try again.')
