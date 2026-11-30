import { describe, it, expect } from 'vitest'
import { friendlyError } from '../errors'

describe('friendlyError', () => {
  it('names contract reverts in plain words, even when nested in a cause', () => {
    const err = { message: 'Execution reverted', cause: { name: 'ContractFunctionRevertedError', message: 'reverted with HeartbeatNotMissed()' } }
    expect(friendlyError(err)).toMatch(/still alive|checked in recently/i)
  })

  it('maps API error codes', () => {
    expect(friendlyError(Object.assign(new Error('x'), { code: 'pass_invalid' }))).toMatch(/revoked or has expired/)
    expect(friendlyError('persona_busy')).toMatch(/minute/)
  })

  it('recognises wallet rejections, empty wallets, rate limits and dead networks', () => {
    expect(friendlyError(new Error('User rejected the request.'))).toMatch(/Nothing was signed/)
    expect(friendlyError(new Error('insufficient funds for gas * price + value'))).toMatch(/gas money/)
    expect(friendlyError({ status: 429, message: 'nope' })).toMatch(/Wait a few seconds/)
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/connection/)
  })

  it('never shows raw RPC dumps', () => {
    const dump = new Error(
      'The contract function "attestDeath" reverted with the following reason:\nRequest Arguments:\n  from: 0x8Fcf46291F12Ab11D5616A845f939d8c3dB0EdD5\nContract Call: ... viem@2.58.0'
    )
    expect(friendlyError(dump, 'fallback')).toBe('fallback')
  })

  it('passes short, human messages through', () => {
    expect(friendlyError(new Error('Name at least one heir.'))).toBe('Name at least one heir.')
  })
})
