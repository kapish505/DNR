---
inclusion: fileMatch
fileMatchPattern: "web/**"
---

# UI Theme Guidelines

## Visual Style

- **Dark graveyard theme**: "A parish death register by candlelight". Solemn, exact, a little warm
- **Colors**: 
  - Base: Near-black stone `#0B0B0D`
  - Text: Bone `#E7E1D6`
  - Accent: Candle amber `#E8A33D` (the ONLY accent color)
- **Typography**: Display serif headlines via next/font; sentence case everywhere
- **Accessible contrast**: All text and interactive elements must meet WCAG AA standards minimum
- **No decorative spookiness**: Gothic or graveyard elements must signal actual state, not merely decorate
- **No emojis**: Replace every emoji with custom inline SVG

## State Signaling

Spooky visual elements must communicate system state clearly and unambiguously:

- **ALIVE**: Live ECG line driven by real heartbeat timer + countdown ring to next required beat
- **MISSED**: Line flatlines; attest panel unlocks showing N-of-M as candles being lit
- **DECEASED**: Consent card turns into engraved headstone showing rules as epitaph
- **SUMMONED**: Lit candle in seance header whose flame shortens toward pass expiry; persona text streams in like ink
- **REVOKED**: Candle snuffs with smoke wisp, last message fades to ash, input locks showing revoke tx

## Additional Requirements

- **Audit log**: "Book of the Dead" ledger with filters and Etherscan links
- **Landing page**: Story in 3 scroll beats + live counter of protected people, active passes, revocations
- **Demo split view** (`/demo`): Estate on left, seance on right, so revoke → silence happens on one screen

## Accessibility

- WCAG AA contrast minimum (checked)
- State changes must not rely on color alone (use icons, text, or patterns)
- Keyboard navigation support with visible focus states
- Screen reader friendly labels and ARIA attributes
- `prefers-reduced-motion` fallbacks for all animations
- 375px mobile responsive
- Lighthouse: a11y ≥ 95, perf ≥ 90

## Color Discipline

State is shown by shape, motion and label, never by extra hues. The only colours are stone, bone, amber, and bone at reduced opacity.

## Design system (revamp, 2026-11-24)

- **Type**: Cormorant Garamond (500/600) for headlines only, Cinzel only inside the headstone and countdown SVGs, IBM Plex Sans for body, labels and buttons, IBM Plex Mono for addresses, numerals and code. Sentence case, no uppercase tracked labels, no italic for emphasis, no trailing periods on headlines, labels or buttons. Display text uses lining figures (old-style "0" reads as "o").
- **Tokens**: shadcn variables in `web/src/app/globals.css` map to stone, bone and amber. `destructive` is ash, never red. Use `text-ember` (colour only, no glow) for at most one amber phrase per screen.
- **Surfaces**: page `stone`, cards `ash-900`, raised controls `ash-800`, hairlines `bone` at 8 to 10%. No glows, coloured shadows, radial washes, fog blobs or grain. Primary button is bone with dark text; amber is for the flame, the one phrase and selected state badges.
- **Radius**: 6 for chips, 8 to 10 for buttons and inputs, 12 to 16 for cards. No full pills except round status dots.
- **Components**: shadcn/ui (button, card, badge, dialog, tooltip, tabs, input, textarea, label, select, separator, skeleton, progress) themed to the palette. Not the whole library.
- **Motion**: only motion that shows state: candle flicker, ECG sweep, ink (persona speaking), smoke and fade-to-ash (revoked), plus one short entrance (8px rise, 450ms). One curve, `ease-quiet` = cubic-bezier(0.22, 1, 0.36, 1); 150ms for hover and press. No pulse on things that are not live, no `transition-all`, no hover scale. Every animation has a reduced-motion fallback that keeps the state visible.
- **Irreversible actions** (attesting a death, revoking a pass) use press-and-hold (`HoldButton`), never a browser `confirm()`.
- **Landing page** tells one story (Ana) in which the real state visuals play out: rules, heartbeat, flatline, candles, headstone, séance, revocation.

## Easter eggs

Allowed only if they are hidden, triggered by the visitor, never cover content or state, and respect reduced motion. Current set: Konami code (bats), typing "boo" (a ghost), the witching hour (00:00 to 00:59 local), leaving the tab (title changes), 90 seconds idle (a ghost peeks), 13 knocks on the logo, a console note, and the 404 headstone.
