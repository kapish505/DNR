import { describe, it, expect } from 'vitest'
import { sponsorable, sponsorRules, SPONSORED_FUNCTIONS, type SponsorConfig } from '../sponsorship'

const cfg: SponsorConfig = {
  consentToken: '0xE0F52AFeE2A275c5aB74381C11ae14322047BB05',
  summoningPass: '0xCD1d442F0832937E517Aa8f72Fe0a3b3f49A21e4',
  erc6551Registry: '0x000000006551c19487814612e58FE06813775758',
  estateImplementation: '0x68Cf6166bA0dF606ED99f7d74B77dDd264743A8d',
  eas: '0xC2679fBD37d54388Ce493F1DB75320D236e1815e',
  deathSchema: '0x348ad19b2a29d413940566fbba6698b8b7235aec471b4ca8723fa54f9bef96ae',
  estates: ['0x1111111111111111111111111111111111111111'],
}
const rules = sponsorRules(cfg)
const randomAddress = () => '0x' + Array.from({ length: 40 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')

describe('sponsorship allowlist (spec 6, P2)', () => {
  it('sponsors every DNR action on its own contract, in any address case', () => {
    for (const fn of SPONSORED_FUNCTIONS.consentToken)
      expect(sponsorable({ address: cfg.consentToken!.toLowerCase(), functionName: fn }, rules).ok).toBe(true)
    for (const fn of SPONSORED_FUNCTIONS.summoningPass) expect(sponsorable({ address: cfg.summoningPass!, functionName: fn }, rules).ok).toBe(true)
    for (const fn of SPONSORED_FUNCTIONS.estate) expect(sponsorable({ address: cfg.estates![0], functionName: fn }, rules).ok).toBe(true)
  })

  it('refuses any other contract (random addresses)', () => {
    for (let i = 0; i < 500; i++) expect(sponsorable({ address: randomAddress(), functionName: 'mint' }, rules).ok).toBe(false)
  })

  it('refuses functions outside the action list, including on DNR contracts', () => {
    for (const fn of ['transferFrom', 'safeTransferFrom', 'approve', 'setApprovalForAll', 'updateRules', 'updateHeirs', 'mint '])
      expect(sponsorable({ address: cfg.consentToken!, functionName: fn }, rules).ok).toBe(false)
    expect(sponsorable({ address: cfg.summoningPass!, functionName: 'mint' }, rules).ok).toBe(false)
    expect(sponsorable({ address: cfg.consentToken!, functionName: 'revokePass' }, rules).ok).toBe(false)
  })

  it('sponsors the shared registry only for creating a DNR estate', () => {
    const create = (impl: string, token: string) =>
      sponsorable({ address: cfg.erc6551Registry!, functionName: 'createAccount', args: [impl, '0x', 11155111n, token, 7n] }, rules).ok
    expect(create(cfg.estateImplementation!, cfg.consentToken!)).toBe(true)
    expect(create(randomAddress(), cfg.consentToken!)).toBe(false) // someone else's account implementation
    expect(create(cfg.estateImplementation!, randomAddress())).toBe(false) // bound to another NFT
  })

  it('sponsors EAS only for attestations under the DNR death schema', () => {
    const attest = (schema: string) => sponsorable({ address: cfg.eas!, functionName: 'attest', args: [{ schema, data: {} }] }, rules).ok
    expect(attest(cfg.deathSchema!)).toBe(true)
    expect(attest('0x' + '22'.repeat(32))).toBe(false)
    expect(sponsorable({ address: cfg.eas!, functionName: 'revoke', args: [] }, rules).ok).toBe(false)
  })

  it('refuses everything when nothing is configured', () => {
    expect(sponsorable({ address: cfg.consentToken!, functionName: 'mint' }, sponsorRules({})).ok).toBe(false)
  })
})
