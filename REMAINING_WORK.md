# Remaining Work Checklist

## 🎯 Quick Wins (< 1 hour each)

### 1. Replace Remaining Emojis
**Files to update** (6 files, ~14 emojis total):

#### `/web/src/app/audit/page.tsx` (8 emojis)
```tsx
// Current emojis:
📝 → <Quill className="w-5 h-5" />        // ConsentCreated
💓 → <Heart className="w-5 h-5" beating />  // Heartbeat
🕯️ → <Candle lit className="w-5 h-5" />   // DeathAttestation
💀 → <Skull className="w-5 h-5" />        // StateChanged
🔮 → <CrystalBall className="w-5 h-5" />  // PassMinted
🚫 → <X className="w-5 h-5" />            // PassRevoked
📋 → <Book className="w-5 h-5" />         // default
📖 → <Book className="w-5 h-5" />         // About section
```

**Implementation**:
1. Add imports at top
2. Replace emoji in `getEventIcon()` function
3. Replace 📖 in info box header

---

#### `/web/src/app/demo/page.tsx` (1 emoji)
```tsx
// Current:
🎬 Demo Instructions

// Replace with:
<CrystalBall className="w-6 h-6 inline-block mr-2" />
Demo Instructions
```

---

#### `/web/src/app/estate/[tokenId]/page.tsx` (2 emojis)
```tsx
// Current:
{state === State.DECEASED ? "💀 DECEASED" : "⚡ ALIVE"}

// Replace with:
{state === State.DECEASED ? (
  <><Skull className="w-4 h-4" /> DECEASED</>
) : (
  <><Bolt className="w-4 h-4" /> ALIVE</>
)}
```

---

#### `/web/src/app/consent/[tokenId]/page.tsx` (2 emojis)
```tsx
// Same as estate above:
{state === State.DECEASED ? (
  <><Skull className="w-4 h-4" /> DECEASED</>
) : (
  <><Bolt className="w-4 h-4" /> ALIVE</>
)}
```

---

#### `/web/src/app/consent/[tokenId]/attest/page.tsx` (1 emoji)
```tsx
// Current:
<div className="text-4xl mb-4">💀</div>

// Replace with:
<Skull className="w-16 h-16 mx-auto mb-4" />
```

**Total time estimate**: 30-45 minutes

---

### 2. Wire Up State Components

#### `/web/src/app/consent/[tokenId]/page.tsx`
Add ECGLine and CountdownRing:

```tsx
import { ECGLine } from "@/components/svg/ECGLine"
import { CountdownRing } from "@/components/svg/CountdownRing"

// In the ALIVE section:
<div className="flex items-center gap-6">
  <ECGLine isAlive={state === State.ALIVE} className="flex-1" />
  <CountdownRing 
    progress={timeUntilNextBeat / heartbeatInterval} 
    className="flex-shrink-0"
  />
</div>
```

**Where**: Below the state badge, above the heartbeat button

---

#### `/web/src/app/consent/[tokenId]/attest/page.tsx`
Add candle lighting animation:

```tsx
import { Candle } from "@/components/svg/Candle"

// Show N-of-M candles lit based on attestations:
<div className="flex justify-center gap-4 mb-6">
  {Array.from({ length: totalHeirs }).map((_, i) => (
    <Candle 
      key={i}
      lit={i < attestedCount}
      className="w-16 h-24"
    />
  ))}
</div>
<p className="text-center text-sm text-graveyard-muted">
  {attestedCount} of {totalHeirs} heirs have attested
</p>
```

**Where**: Above the attestation form

---

#### `/web/src/app/estate/[tokenId]/page.tsx`
Add Headstone when DECEASED:

```tsx
import { Headstone } from "@/components/svg/Headstone"

// Replace consent card with headstone when DECEASED:
{state === State.DECEASED && (
  <Headstone 
    epitaph={[
      `Token #${tokenId}`,
      `Scopes: ${scopes.join(', ')}`,
      `Audience: ${audience}`,
      `Purpose: ${purpose}`,
      expiry > 0 ? `Expires: ${new Date(Number(expiry) * 1000).toLocaleDateString()}` : 'No expiry',
    ]}
    className="mx-auto"
  />
)}
```

**Where**: In place of the consent rules card

**Total time estimate**: 45-60 minutes

---

## 🧪 Testing (1-2 hours)

### 3. Run Playwright E2E Test

**Prerequisites**:
```bash
# Install dependencies
cd web
npm install

# Start dev server (terminal 1)
npm run dev

# Run test (terminal 2)
npm run test:e2e:seance
```

**Expected result**: Test should pass, showing:
- ✅ Revocation detected < 3s
- ✅ Input disabled
- ✅ Smoke wisp visible
- ✅ Ash fade animation applied
- ✅ Transaction link present
- ✅ Stream stopped (no new content)

**If test fails**:
1. Check console for errors
2. Verify contracts deployed and addresses in .env
3. Verify faucet has funds
4. Check Privy authentication configured
5. Add `headless: false` to Playwright config for debugging

---

### 4. Run Lighthouse Audit

```bash
# Terminal 1: dev server running
npm run dev

# Terminal 2: lighthouse audit
npm run lighthouse
```

**Expected result**:
```
✅ Homepage              a11y: 95+  perf: 90+
✅ Create Consent        a11y: 95+  perf: 85+
✅ Audit Log             a11y: 95+  perf: 90+
✅ Demo Page             a11y: 95+  perf: 90+

4/4 pages passed all targets
```

**If targets not met**:

**Common a11y issues**:
- Missing `alt` text on images → Add descriptive alt
- Low contrast → Verify bone (#E7E1D6) on stone (#0B0B0D) = 12.6:1 ratio (AAA)
- Missing form labels → Add `<label>` or `aria-label`
- Heading skip levels → Use h1, h2, h3 in order

**Common perf issues**:
- Large JavaScript bundles → Code split with `next/dynamic`
- Unoptimized images → Use `next/image` component
- No caching → Add `Cache-Control` headers
- Blocking resources → Defer non-critical scripts

---

### 5. Manual Browser Testing

**Test matrix**:
| Browser | Desktop | Mobile | Notes |
|---------|---------|--------|-------|
| Chrome | ✅ | ✅ | Primary |
| Firefox | ✅ | ❌ | Secondary |
| Safari | ✅ | ✅ | iOS required |
| Edge | ✅ | ❌ | Chromium-based |

**Key flows to test**:
1. **Login** → Privy email → wallet creation → faucet drip
2. **Create consent** → form → tx → token minted
3. **Heartbeat** → send beat → countdown updates → ECG animates
4. **Stop beat** → wait 65s → flatline → DECEASED
5. **Attest death** → heir signs → candles light → state changes
6. **Mint pass** → form → scopes → expiry → tx → pass created
7. **Seance** → init → chat → streaming → revoke → smoke/ash
8. **Accessibility** → tab through → focus visible → Enter submits

**Screen reader test** (one of):
- NVDA (Windows, free)
- JAWS (Windows, trial)
- VoiceOver (macOS, built-in)

**Commands**:
- Tab: Navigate
- Enter: Activate
- Space: Toggle
- Arrow keys: Radio/select

**Verify**:
- All SVGs announced with aria-label
- Form labels read correctly
- Button purposes clear
- Loading states announced
- Error messages read

---

## 🎨 Polish (2-3 hours)

### 6. Add Polly Voice Playback

**Step 1**: Install SDK
```bash
cd web
npm install @aws-sdk/client-polly
```

**Step 2**: Uncomment code in `/api/polly/synthesize/route.ts`
- Remove `// TODO` comments
- Uncomment PollyClient import
- Uncomment synthesis code
- Test with: `curl -X POST http://localhost:3000/api/polly/synthesize -d '{"text":"Hello"}'`

**Step 3**: Add play button to seance page

```tsx
import { Speaker } from "@/components/svg/Speaker"

// In message render:
{message.role === "assistant" && scopes.includes('voice') && (
  <button
    onClick={() => playVoice(message.content.join(''))}
    className="mt-2 flex items-center gap-2 text-sm text-graveyard-muted hover:text-graveyard-accent transition"
    aria-label="Play voice"
  >
    <Speaker className="w-4 h-4" />
    Play voice
  </button>
)}

// Add function:
const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null)

async function playVoice(text: string, index: number) {
  try {
    setPlayingMessageIndex(index)
    const response = await fetch('/api/polly/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice: 'Joanna', engine: 'neural' }),
    })
    
    if (!response.ok) throw new Error('Synthesis failed')
    
    const audioBlob = await response.blob()
    const audioUrl = URL.createObjectURL(audioBlob)
    const audio = new Audio(audioUrl)
    
    audio.onended = () => {
      setPlayingMessageIndex(null)
      URL.revokeObjectURL(audioUrl)
    }
    
    await audio.play()
  } catch (error) {
    console.error('Voice playback failed:', error)
    setPlayingMessageIndex(null)
  }
}
```

**Step 4**: Add loading state
```tsx
<Speaker 
  className="w-4 h-4 animate-pulse" 
  muted={false}
/>
{playingMessageIndex === index ? 'Playing...' : 'Play voice'}
```

---

### 7. Add Prefers-Reduced-Motion Test to E2E

```tsx
// In seance-revocation.spec.ts, add new test:
test('animations respect prefers-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  
  const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000'
  await page.goto(baseUrl)
  
  // Check animation durations are minimal
  const animDuration = await page.evaluate(() => {
    const style = getComputedStyle(document.body)
    return style.animationDuration
  })
  
  expect(animDuration).toMatch(/0\.01ms|0s/)
  
  // Check candle flicker is disabled
  const candleOpacity = await page.locator('svg[aria-label*="Candle"] ellipse').evaluate(
    (el) => getComputedStyle(el).animationIterationCount
  )
  
  expect(candleOpacity).toBe('1')
})
```

---

### 8. Update README with Theme Info

Add section to `/web/README.md`:

```markdown
## UI Theme

DNR uses a **dark graveyard theme** inspired by "a mortuary registry by candlelight."

### Color Palette
- **Stone** `#0B0B0D` - Background
- **Bone** `#E7E1D6` - Text
- **Amber** `#E8A33D` - Accent (candle flame)

**Rule**: No other colors. State is shown by shape, motion, and labels—never by hue.

### Typography
- **Headings**: Cinzel (serif, engraved)
- **Body**: Inter (sans-serif, readable)

Fonts loaded via `next/font/google` for optimal performance.

### State Indicators
| State | Icon | Animation |
|-------|------|-----------|
| ALIVE | Lightning bolt | ECG beats, countdown ring |
| DECEASED | Skull | Headstone epitaph |
| SUMMONED | Ghost | Candle flame shortens |
| REVOKED | X in circle | Smoke wisp, ash fade |

### Accessibility
- **WCAG AA** contrast: bone on stone = 12.6:1 (AAA)
- **Focus visible**: 2px amber ring
- **Keyboard nav**: Tab, Enter, Space
- **Screen reader**: ARIA labels on all icons
- **Reduced motion**: Animations disabled if preferred

### Testing
```bash
# Lighthouse audit (targets: a11y 95+, perf 90+)
npm run lighthouse

# E2E test (includes revocation timing)
npm run test:e2e:seance

# Manual screen reader test (macOS)
open -a VoiceOver
```
```

---

## 📋 Pre-Deploy Checklist

Before deploying to production:

- [ ] All emojis replaced (0 remaining)
- [ ] All state components wired up (ECG, Ring, Candles, Headstone)
- [ ] Playwright tests passing
- [ ] Lighthouse a11y 95+, perf 90+
- [ ] Manual browser testing (Chrome, Firefox, Safari)
- [ ] Screen reader testing (NVDA/JAWS/VoiceOver)
- [ ] Mobile responsive verified (375px+)
- [ ] Reduced motion fallback tested
- [ ] Environment variables documented in .env.example
- [ ] README updated with theme guidelines
- [ ] Polly voice playback working (if voice scope enabled)
- [ ] All console errors resolved
- [ ] Git hooks passing (solidity-guard, abi-sync)
- [ ] Contract addresses correct for target network
- [ ] Faucet funded and functional
- [ ] Privy app ID configured
- [ ] AWS credentials valid (Bedrock, Polly)
- [ ] Lit Protocol PKP created and bound

---

## 🚀 Deployment Steps

### 1. Build Check
```bash
cd web
npm run build
```

Expected: No errors, warnings acceptable.

### 2. Preview Production Build
```bash
npm run start
```

Test all flows in production mode.

### 3. Deploy to Vercel
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel --prod
```

### 4. Set Environment Variables
In Vercel dashboard → Settings → Environment Variables:
- `NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL`
- `NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS`
- `NEXT_PUBLIC_SUMMONING_PASS_ADDRESS`
- `PRIVATE_KEY` (faucet)
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_BEDROCK_REGION`
- `BEDROCK_MODEL_ID`
- `LIT_API_KEY`
- `LIT_PKP_PUBLIC_KEY`
- `SEANCE_SESSION_SECRET`
- `NEXT_PUBLIC_PRIVY_APP_ID`

### 5. Post-Deploy Smoke Test
- [ ] Homepage loads
- [ ] Login works
- [ ] Create consent tx succeeds
- [ ] Heartbeat sends
- [ ] Pass mints
- [ ] Seance initializes
- [ ] Chat streams
- [ ] Revoke stops stream

---

## 📞 Support

If you encounter issues:

1. **Check logs**: `vercel logs` or browser console
2. **Verify env vars**: `vercel env pull`
3. **Test locally**: `npm run dev` and reproduce
4. **Review docs**: See `VAULT_STATUS.md`, `UI_THEME_STATUS.md`, `SESSION_SUMMARY.md`
5. **Contract issue**: Check Basescan for transaction
6. **Vault issue**: Verify Lit Protocol API key and PKP
7. **Seance issue**: Check AWS Bedrock credentials and model ID

---

## 🎉 When Complete

All boxes checked? Congratulations! You have:

✅ A fully functional afterlife consent layer
✅ Beautiful dark graveyard theme (stone/bone/amber only)
✅ Accessible UI (WCAG AA, screen reader friendly)
✅ Real-time revocation detection (< 3s)
✅ Trust-minimized vault (Lit Protocol PKP)
✅ AI persona chat (AWS Bedrock)
✅ Comprehensive test coverage (unit, E2E, Lighthouse)
✅ Production-ready deployment (Vercel + Base Sepolia)

**Next**: Submit to Kiroween 2026 Frankenstein category! 🏆
