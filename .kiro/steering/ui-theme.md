---
inclusion: fileMatch
fileMatchPattern: "web/**"
---

# UI Theme Guidelines

## Visual Style

- **Dark graveyard theme**: "A parish register kept by candlelight in a churchyard". Solemn, warm, alive with one light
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

## Design system (candlelit churchyard, 2026-11-28)

- **World**: a parish register kept by candlelight in a churchyard. The candle is the only light source; light appears where a candle is and nowhere else.
- **Palette** (tailwind names kept): `stone` #0A0F0C yew-black ground, `ash-900` #121A15 moss card, `ash-800` #1A241E raised moss, `ash-400` #93A58F lichen (secondary text), `bone` #EAE3D2 text, `amber` #E8A33D candle. `destructive` is lichen, never red.
- **Type** (self-hosted in `web/src/app/fonts`): IM Fell English (regular and italic) for headlines and display sentences; Hanken Grotesk for interface and body; IBM Plex Mono for addresses, hashes and code; Cinzel only inside the headstone and countdown SVGs. Fell has one weight: never bold it. Numbers that must read cleanly (counters) use Hanken with tabular figures, not Fell.
- **Signature moment**: the hero candle (`components/landing/HeroCandle.tsx`) strikes on load (`--ignite`), its light reveals the headline and follows the pointer, embers rise (`components/motion/Embers.tsx`), and the candle burns down in place as the hero scrolls away (`--burn`: the wax shortens, the flame rides down, wax pools in the dish). One rAF loop writes these CSS variables; scrolling never re-renders React.
- **Story** (`components/landing/StoryBook.tsx`): Ana's story is a black-paged parish register open on a desk by candlelight. Scroll turns each leaf in 3D (`--turn`); the left page is the chapter with its on-chain margin note, the right page is the scene inked in (wax-sealed entry, ink ECG, heirs' candles and the rising headstone, the séance, a Revoked stamp). Ribbons mark chapters. Phones get stacked pages.
- **Background** (`components/atmosphere/Atmosphere.tsx`): a churchyard behind every page: moon behind passing cloud, distant lightning, a far cemetery with mausoleum, bare trees and iron fence, drifting ground fog, bats crossing now and then. Cards carry a faint cobweb (`.card::before`, `.cobweb`).
- **Landing arc**: hero question, the problem already happening, Ana's story (each chapter carries one on-chain line), five stitched parts (`Stitched.tsx`, the Frankenstein view, id `how`), AI builders, live proof, final candle. Do not reintroduce a separate four-step section: the story is the walkthrough.
- **Motion system** (`components/motion/hooks.ts`, keyframes in `globals.css`): lines warm as the reader passes them (`.carried-line`), story scenes open as a widening circle of light (`.scene-in`) with per-chapter ambient light (`.story-glow`), the five parts are sewn by a scroll-drawn thread and jolt alive with a lightning flash (`.stitch-patch`, `.stitch-flash`), the MCP call types itself out and its verdict lands like a wax seal (`.seal-in`), the final candle catches when it comes into view (`.final-bloom`), app pages fade in (`.page-in`), nav links draw a thread of light on hover. State motion stays: flicker, ECG, ink, smoke, fade-to-ash.
- **Headstone** (`components/svg/Headstone.tsx`): a 3D slab with thickness and a plinth, weathered with lichen and a crack, mist drifting at its foot; every epitaph line is sized to fit the face; it tilts toward the pointer and the epitaph warms on hover.
- **Ghost guide** (`components/site/GhostGuide.tsx`): flies in on every page along a CSS motion path with afterimages and rests bottom-left. Its glints follow the pointer; it blushes and giggles on hover, dozes (z's) after 25 s of stillness and startles awake, shivers at wild scrolling, screams when the skeleton is shattered (`dnr:shatter`), and dodges a fast swipe. Clicking opens a chat: where am I, where next, tell me a secret (hints at the easter eggs). It speaks unprompted once per page per visitor on wide screens.
- **Aware add-ons** (`components/spooky`, one shared pointer tracker in `components/motion/pointer.ts`): jack-o'-lanterns whose eye-lights follow the pointer and flare when it is near; bat roosts that scatter when the pointer comes close and return; spiders that drop on a thread after a few still seconds and retreat on movement; the hero's `HeartbeatMonitor`, a phosphor trace that quickens with pointer speed and pulses the candlelight on each beat (`dnr:beat` event); the hero flame leans away from fast movement.
- **Writing, not fading**: text that appears does so word by word in wet ink (`components/motion/Written.tsx`, `.word-write`), never with blur fades. The story book's pages write themselves once, on first sight.
- **No overlay boxes**: `.card` is an engraved rule over content sitting straight in the churchyard. Create-page choices are candles that light when chosen (`.choice`), and the preview stone stands in its own patch of ground (`.grave-plot`).
- **Built with** (`components/landing/BuiltWith.tsx`, `components/spooky/Marionette.tsx`): the stack as the creature's anatomy. A hand-built SVG skeleton hangs from a hook as a Verlet ragdoll: it sways, recoils from a fast pointer, can be grabbed and flung (touch too), has will-o'-wisp eyes that track you and a jaw that chatters up close, and can be shattered (button or double-click) and snapped back together by lightning. The organ being read glows. Static under reduced motion.
- **Cursor**: a bat (`globals.css`, fine pointers only), wings raised over anything clickable; text fields keep the text cursor.
- **Easing**: `ease-quiet` = cubic-bezier(0.22, 1, 0.36, 1) for everything.
- **Reduced motion**: every effect above checks `prefers-reduced-motion` and shows its end state (candle lit, lines lit, timeline full).
- **Irreversible actions** (attesting a death, revoking a pass) use press-and-hold (`HoldButton`), never a browser `confirm()`.

## Easter eggs

Allowed only if they are hidden, triggered by the visitor, never cover content or state, and respect reduced motion. Current set: Konami code (bats), typing "boo" (a ghost), the witching hour (00:00 to 00:59 local), leaving the tab (title changes), 90 seconds idle (a ghost peeks), 13 knocks on the logo, a console note, and the 404 headstone.
