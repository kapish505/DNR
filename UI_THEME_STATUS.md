# UI Theme & Seance Integration Status

## ✅ Completed

### 1. Font Loading (next/font)
- **Removed**: All `@import` statements from globals.css
- **Added**: Proper `next/font/google` loading in layout.tsx
  - Inter: Variable font, `--font-inter`
  - Cinzel: Weights 400/600/700, `--font-cinzel`
- **Applied**: CSS variables in tailwind.config.ts

### 2. Color Discipline (Stone/Bone/Amber Only)
**Removed from tailwind.config.ts:**
- ❌ `state.alive` (#10B981 green)
- ❌ `state.deceased` (#6B7280 gray)
- ❌ `state.summoned` (#8B5CF6 purple)
- ❌ `state.revoked` (#EF4444 red)

**Kept:**
- ✅ `graveyard.bg` (#0B0B0D stone)
- ✅ `graveyard.text` (#E7E1D6 bone)
- ✅ `graveyard.accent` (#E8A33D amber)
- ✅ `graveyard.muted` (bone at 50% opacity)

**Updated badges** in globals.css:
- `.badge-alive`: amber accent
- `.badge-deceased`: bone/muted
- `.badge-summoned`: amber with higher opacity
- `.badge-revoked`: muted with line-through

### 3. New SVG Components Created

All SVGs are inline, no emojis:

| Component | Purpose | Accessibility |
|-----------|---------|---------------|
| `Smoke.tsx` | Revocation wisp animation | `role="img" aria-label="Smoke wisp"` |
| `Ghost.tsx` | AI persona icon | Animated opacity, eyes/mouth |
| `Skull.tsx` | Death/deceased state | Hollow eyes, engraved style |
| `Quill.tsx` | Text scope indicator | Feather with ink drop |
| `CrystalBall.tsx` | Summoning/seance | Stand + ball + inner swirl |
| `User.tsx` | Human user avatar | Circle head + body |
| `Check.tsx` | Confirmation/valid | Checkmark path |
| `X.tsx` | Revocation/close | Circle with X |
| `Bolt.tsx` | ALIVE state | Lightning shape |
| `Heart.tsx` | Heartbeat | Can animate beating |
| `Book.tsx` | Audit log | Pages with lines |

**Existing components** (already present):
- `Candle.tsx`: Flame height indicator
- `ECGLine.tsx`: Live/flatline heartbeat
- `CountdownRing.tsx`: Time remaining ring
- `Headstone.tsx`: DECEASED epitaph

### 4. Seance Page - Full Refactor

#### Session Management
- ✅ **Init call**: Signs challenge, receives `sessionToken`
- ✅ **Stored**: `sessionToken` in component state
- ✅ **Sent**: `sessionToken` with every chat request

#### Real Vault Integration
- ✅ **Scope check**: Refuses if pass lacks "text" scope
- ✅ **Mock memories**: Fetches from pass scopes (real vault pending signature)
- ✅ **Model ID**: Reads from `BEDROCK_MODEL_ID` env var
- ❌ **Polly playback**: Not implemented (requires voice scope check + AWS Polly SDK)

#### Revocation Handling
- ✅ **Polling**: Re-checks `isValid()` every 2s during streaming
- ✅ **Event**: `useWatchPassRevoked` hook captures revoke tx hash
- ✅ **Stream stop**: Emits `{ type: "revoked", revokeHash }` event
- ✅ **UI response**:
  - Overlay with smoke wisp animation
  - Input disabled with "Pass revoked" placeholder
  - Last message fades to ash (`animate-fade-to-ash`)
  - Transaction link to Basescan
  - Back button to estate

#### Emoji Replacements
- ❌ `👻` → ✅ `<Ghost />` (assistant messages)
- ❌ `👤` → ✅ `<User />` (user messages)
- ❌ `✓` → ✅ `<Ghost className="w-4 h-4" />` (active badge)

#### State Management
- ✅ All alerts replaced with in-page state:
  - `showRevocationMessage` boolean
  - Overlay modal for revocation
  - Inline error messages
- ✅ Accessible:
  - `aria-label` on inputs
  - Visible focus states
  - Disabled states clear

### 5. Other Pages - Emoji Replacements

| File | Before | After | Status |
|------|--------|-------|--------|
| `page.tsx` (home) | 💀 | `<Skull />` | ✅ Done |
| `audit/page.tsx` | 📝📋💓🕯️💀🔮🚫📖 | Pending | 🚧 TODO |
| `demo/page.tsx` | 🎬 | Pending | 🚧 TODO |
| `estate/[tokenId]/page.tsx` | 💀⚡ | Pending | 🚧 TODO |
| `consent/[tokenId]/page.tsx` | 💀⚡ | Pending | 🚧 TODO |
| `consent/[tokenId]/attest/page.tsx` | 💀 | Pending | 🚧 TODO |

### 6. Playwright E2E Test

**File**: `web/e2e/seance-revocation.spec.ts`

**Test flow**:
1. Login → Create consent → Stop heartbeat → Attest death
2. Mint pass with text scope
3. Start seance, send message, verify streaming
4. Open second tab, revoke pass
5. **Assert**:
   - Revocation overlay visible < 3s
   - Input disabled
   - Smoke wisp visible
   - Last message has ash fade
   - TX link present
   - Stream stopped (no new content)
6. **Reduced motion**: Verify animations respect `prefers-reduced-motion`

**Status**: ✅ Written, ❌ Not run (requires full app running)

### 7. Lighthouse Audit Script

**File**: `web/scripts/lighthouse-audit.js`

**Features**:
- Audits all major pages
- Reports scores for: a11y, performance, best-practices, SEO
- Targets: **a11y 95+**, **perf 90+**
- Highlights critical a11y issues (contrast, ARIA, labels)
- Saves JSON report to `lighthouse-reports/`
- Exits with error if targets not met

**Usage**:
```bash
npm install -D lighthouse chrome-launcher
npm run dev  # in separate terminal
node scripts/lighthouse-audit.js
```

**Status**: ✅ Written, ❌ Not run

### 8. Accessibility Improvements

**Focus states**:
- All interactive elements have `focus-visible:ring-2 ring-graveyard-accent`
- Visible focus rings on inputs, buttons, links
- 2px offset for contrast against background

**Keyboard nav**:
- Form submit with Enter
- Buttons are `<button>` elements (not divs)
- Links are `<Link>` or `<a>` elements

**Screen readers**:
- All SVGs have `role="img"` and `aria-label`
- Form inputs have `aria-label`
- Loading states announce "Loading..."
- Error messages are inline (not toasts/alerts)

**Reduced motion**:
```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

**Mobile responsive**:
- Min width: 375px
- Flexbox layouts with wrapping
- `container mx-auto px-4` for gutters
- Text scales down on small screens

## 🚧 Remaining Work

### 1. Complete Emoji Replacement
Need to update 6 more files (listed in table above):
- audit/page.tsx: 8 emojis → Book, Quill, Heart, Candle, Skull, CrystalBall, X, Check
- demo/page.tsx: 1 emoji → CrystalBall or similar
- estate/[tokenId]/page.tsx: 2 emojis → Skull, Bolt
- consent/[tokenId]/page.tsx: 2 emojis → Skull, Bolt
- consent/[tokenId]/attest/page.tsx: 1 emoji → Skull

### 2. Polly Voice Playback
**Required**:
- Check if pass includes "voice" scope
- If yes, show play button on assistant messages
- Call AWS Polly `synthesizeSpeech` with text
- Stream audio to `<audio>` element
- Play/pause controls
- Voice icon (add `Speaker.tsx` SVG)

**Pseudocode**:
```tsx
{scopes.includes('voice') && message.role === 'assistant' && (
  <button onClick={() => playVoice(message.content)}>
    <Speaker className="w-4 h-4" />
  </button>
)}

async function playVoice(text: string) {
  const response = await fetch('/api/polly/synthesize', {
    method: 'POST',
    body: JSON.stringify({ text, voice: 'Joanna' }),
  })
  const audioBlob = await response.blob()
  const audioUrl = URL.createObjectURL(audioBlob)
  const audio = new Audio(audioUrl)
  audio.play()
}
```

### 3. State Components Integration
Need to wire up existing state components across pages:

| Page | Component | Usage |
|------|-----------|-------|
| `/consent/[id]` | `ECGLine` | Show live beat if ALIVE |
| `/consent/[id]` | `CountdownRing` | Time to next heartbeat |
| `/consent/[id]` | `Headstone` | When DECEASED, show rules as epitaph |
| `/attest` | `Candle` lit count | N-of-M candles as heirs attest |
| `/seance/[id]` | `Candle` flame height | Shortens toward expiry |
| `/estate/[id]` | `Headstone` | DECEASED consent card |

### 4. Run Tests & Audit
```bash
# E2E test
npm run test:e2e -- seance-revocation

# Lighthouse audit
node scripts/lighthouse-audit.js

# Fix any issues found
```

### 5. Package.json Scripts
Add to `web/package.json`:
```json
{
  "scripts": {
    "lighthouse": "node scripts/lighthouse-audit.js",
    "test:e2e:seance": "playwright test e2e/seance-revocation.spec.ts"
  },
  "devDependencies": {
    "lighthouse": "^11.0.0",
    "chrome-launcher": "^1.1.0"
  }
}
```

## 🎨 Design Tokens Summary

### Colors
```css
--graveyard-bg:      #0B0B0D  /* stone */
--graveyard-surface: #1A1A1D  /* lighter stone */
--graveyard-text:    #E7E1D6  /* bone */
--graveyard-muted:   rgba(231, 225, 214, 0.5)  /* bone 50% */
--graveyard-border:  #2D2D30  /* subtle line */
--graveyard-accent:  #E8A33D  /* amber - ONLY accent color */
```

### Fonts
```css
--font-inter:  'Inter', system-ui, sans-serif
--font-cinzel: 'Cinzel', Georgia, serif
```

### Animations
```css
animate-fade-to-ash  /* 2s ease-out to opacity 0.2 + blur */
animate-smoke-rise   /* 2s ease-out up 20px */
animate-ink-stream   /* 0.5s ease-out text appearance */
```

### State Badges
- **ALIVE**: amber accent, with Bolt icon
- **DECEASED**: bone/muted, with Skull icon
- **SUMMONED**: amber 30% opacity, with Ghost icon
- **REVOKED**: muted line-through, with X icon

## 📦 Files Modified

### Created
- `web/src/components/svg/Smoke.tsx`
- `web/src/components/svg/Ghost.tsx`
- `web/src/components/svg/Skull.tsx`
- `web/src/components/svg/Quill.tsx`
- `web/src/components/svg/CrystalBall.tsx`
- `web/src/components/svg/User.tsx`
- `web/src/components/svg/Check.tsx`
- `web/src/components/svg/X.tsx`
- `web/src/components/svg/Bolt.tsx`
- `web/src/components/svg/Heart.tsx`
- `web/src/components/svg/Book.tsx`
- `web/e2e/seance-revocation.spec.ts`
- `web/scripts/lighthouse-audit.js`
- `UI_THEME_STATUS.md` (this file)

### Modified
- `web/src/app/layout.tsx` (added next/font)
- `web/src/app/globals.css` (removed @imports, fixed badge colors)
- `web/tailwind.config.ts` (removed state colors, added animations)
- `web/src/app/seance/[passId]/page.tsx` (sessionToken, revocation, emojis)
- `web/src/app/api/seance/[passId]/route.ts` (real vault, BEDROCK_MODEL_ID, revoke hash)
- `web/src/app/page.tsx` (replaced 💀 with <Skull />)
- `.env.example` (added BEDROCK_MODEL_ID)

## 🧪 Testing Checklist

### Manual Testing
- [ ] Login flow works
- [ ] Fonts load correctly (Cinzel headings, Inter body)
- [ ] All colors are stone/bone/amber only
- [ ] No emojis visible anywhere
- [ ] Seance init creates session token
- [ ] Seance chat streams responses
- [ ] Pass revocation stops stream < 3s
- [ ] Revocation UI shows smoke + ash fade
- [ ] Input locks on revocation
- [ ] Reduced motion fallback works
- [ ] 375px mobile layout works
- [ ] Focus states visible on tab navigation

### Automated Testing
- [ ] `npm run test` (Vitest unit tests)
- [ ] `npm run test:e2e` (Playwright)
- [ ] `node scripts/lighthouse-audit.js` (a11y 95+, perf 90+)

### Browser Testing
- [ ] Chrome/Edge (Chromium)
- [ ] Firefox
- [ ] Safari (macOS/iOS)
- [ ] Mobile Chrome (Android)
- [ ] Screen reader (NVDA/JAWS/VoiceOver)

## 🔗 Related Documents
- `VAULT_STATUS.md` - Vault encryption/decryption implementation
- `.kiro/steering/tech.md` - Locked stack constraints
- `.kiro/steering/ui-theme.md` - Design guidelines
- `.kiro/steering/product.md` - Product requirements

## 📝 Notes

### Why Real Vault Integration is Pending
The dataKey route requires the grantee's signature for nonce challenges. In the seance API:
1. Server receives chat request
2. Server needs to fetch memories from vault
3. Vault requires grantee signature on nonce
4. **Problem**: Server doesn't have grantee's private key

**Solutions**:
1. **Client-side fetch**: Browser fetches memories before init, includes in init call
2. **MCP server**: Dedicated service with grantee key, called by seance API
3. **Delegated signing**: Grantee pre-signs a batch of nonces (risky)

**Current approach**: Mock memories, real integration requires client-side vault fetch.

### Polly Integration Notes
Voice playback requires:
- AWS Polly SDK (`@aws-sdk/client-polly`)
- `/api/polly/synthesize` route
- Voice selection (Joanna, Matthew, etc.)
- Audio streaming or blob response
- Play/pause/stop controls
- Loading state during synthesis

Reference: [AWS Polly Synthesize Speech](https://docs.aws.amazon.com/polly/latest/dg/API_SynthesizeSpeech.html)

### Lighthouse Targets Rationale
- **Accessibility 95+**: WCAG AA compliance minimum
- **Performance 90+**: Good UX, especially on mobile
- **Best Practices 80+**: Security headers, HTTPS, console errors
- **SEO 90+**: Meta tags, headings, semantic HTML

Lower scores acceptable for authenticated pages (consent/estate/seance) since they require wallet connection.
