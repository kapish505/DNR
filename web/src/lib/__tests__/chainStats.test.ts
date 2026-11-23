import { describe, it, expect } from 'vitest'
import { pagedLogs } from '../chainStats'

describe('pagedLogs', () => {
  it('covers the whole range exactly once, in order', async () => {
    const seen: Array<[bigint, bigint]> = []
    const blocks = await pagedLogs(
      async (from, to) => {
        seen.push([from, to])
        const out: bigint[] = []
        for (let b = from; b <= to; b++) out.push(b)
        return out
      },
      100n,
      25_123n
    )
    expect(blocks.length).toBe(25_024)
    expect(blocks[0]).toBe(100n)
    expect(blocks[blocks.length - 1]).toBe(25_123n)
    for (let i = 1; i < seen.length; i++) expect(seen[i][0]).toBe(seen[i - 1][1] + 1n)
  })

  it('halves the window when the RPC rejects a range', async () => {
    const sizes: bigint[] = []
    const blocks = await pagedLogs(
      async (from, to) => {
        const size = to - from + 1n
        sizes.push(size)
        if (size > 2_500n) throw new Error('block range too large')
        return [from]
      },
      0n,
      9_999n
    )
    expect(sizes.slice(0, 3)).toEqual([10_000n, 5_000n, 2_500n])
    expect(blocks).toEqual([0n, 2_500n, 5_000n, 7_500n])
  })

  it('gives up once the window cannot shrink further', async () => {
    await expect(
      pagedLogs(async () => {
        throw new Error('rpc down')
      }, 0n, 100_000n)
    ).rejects.toThrow('rpc down')
  })

  it('returns nothing for an empty range', async () => {
    expect(await pagedLogs(async () => [1], 10n, 9n)).toEqual([])
  })
})
