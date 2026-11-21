# DNR Web UI

Next.js web application for Do Not Resurrect with Privy embedded wallets.

## Features

### Pages
- **Landing** (`/`) - Hero, demo flow, authentication
- **Consent Creation** (`/consent/create`) - Create new consent tokens
- **Heartbeat Management** (`/consent/[tokenId]`) - Monitor and send heartbeats
- **Heir Attestation** (`/consent/[tokenId]/attest`) - Attest death with M-of-N threshold
- **Estate Management** (`/estate/[tokenId]`) - Mint and revoke summoning passes
- **Seance Chat** (`/seance/[passId]`) - AI persona chat interface
- **Public Audit Log** (`/audit`) - Transparent event history

### Theme
- Dark graveyard aesthetic with deep backgrounds
- Ethereal purple accent (#7c3aed)
- State-signaling colors:
  - 🟢 ALIVE (green)
  - ⚫ DECEASED (gray)
  - 🟣 SUMMONED (purple)
  - 🔴 REVOKED (red)
- WCAG AA accessible contrast
- Custom animations (heartbeat, pulse, fade)

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with Privy credentials and contract addresses
```

## Development

```bash
npm run dev
# Visit http://localhost:3000
```

## Build

```bash
npm run build
npm start
```

## Environment Variables

Required:
- `NEXT_PUBLIC_PRIVY_APP_ID` - Privy app ID
- `PRIVY_APP_SECRET` - Privy secret (server-only)
- `NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS` - Deployed ConsentToken address
- `NEXT_PUBLIC_SUMMONING_PASS_ADDRESS` - Deployed SummoningPass address
- `NEXT_PUBLIC_RPC_URL` - RPC endpoint
- `FAUCET_PRIVATE_KEY` - Private key for ETH faucet (backend)

## Contract Integration

All pages currently use mock data. To integrate with deployed contracts:

1. Update contract addresses in `.env`
2. Implement wagmi hooks in `src/hooks/`:
   - `useConsentToken.ts`
   - `useSummoningPass.ts`
3. Replace mock data with contract reads/writes
4. Add event listeners for real-time updates

## Testing

```bash
# Unit tests
npm test

# E2E tests
npm run test:e2e
```

## Deployment

Deploy to Vercel:

```bash
vercel
```

Or any Next.js-compatible platform.

## TODO

- [ ] Implement wagmi contract hooks
- [ ] Replace mock data with real contract interactions
- [ ] Add event listeners for on-chain updates
- [ ] Implement faucet API route (`/api/auth/faucet`)
- [ ] Add loading skeletons
- [ ] Implement error boundaries
- [ ] Add E2E tests with Playwright
- [ ] Accessibility audit with axe-core
- [ ] Performance optimization
