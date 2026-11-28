# DNR rules ↔ RSL 1.0

Source: RSL 1.0 ("RSL-SPEC-1.0", Recommendation, 2025-12-10), https://rslstandard.org/rsl, read 2026-11-27.

**There is no published RSL-MEDIA.** The spec defines no media, voice or likeness vocabulary; its only media material is embedding RSL in file metadata (section 4.8) and encrypted media (section 7). So DNR maps to **RSL 1.0 core only**, and nothing here claims to follow "RSL-MEDIA".

Code: `web/src/lib/rsl.ts` (`toRsl`, `fromRsl`). Tests: `web/src/lib/__tests__/rsl.test.ts`.

## How DNR fields map

| DNR field | RSL 1.0 | Notes |
|---|---|---|
| audience = DO_NOT_RESURRECT | `<prohibits type="usage">all</prohibits>` | The clearest "no AI use of this person" RSL can express |
| audience = ANYONE or FAMILY_ONLY | `<permits type="usage">ai-input</permits>` | A summoning pass lets an AI use released memories as input to answer. That is RSL's `ai-input`, not training |
| (always, unless DO_NOT_RESURRECT) | `<prohibits type="usage">ai-train ai-index</prohibits>` | DNR never consents to training a model on the person, or indexing them. A persona is built per séance from released memories and nothing else |
| purpose = PRIVATE | `<permits type="user">personal non-commercial</permits>` and `<prohibits type="user">commercial</prohibits>` | |
| purpose = COMMERCIAL | `<permits type="user">personal non-commercial commercial</permits>` | |
| consent record | `<content url="…/consent/{id}">` | `url` is required by RSL |
| payment | (omitted) | RSL: no `<payment>` means free. Estate fees (spec 9) will map to `<payment type="use">` once they exist |

## DNR extensions (namespace `https://github.com/kapish505/DNR/ns/rsl-ext/1`)

RSL 1.0 section 1.2: elements from other namespaces are ignored for Core conformance, while an unknown element *in the RSL namespace* makes a document non-conformant. So DNR's own fields live under `dnr:`, never as invented RSL elements or values.

| Extension | Why RSL cannot say it |
|---|---|
| `dnr:rules@audience` (exact) | RSL users are commercial, non-commercial, education, government and personal. There is no "family only" |
| `dnr:rules@purpose` (exact) | Kept for an exact round trip |
| `dnr:rules@expiry` | RSL has no license expiry in the XML. Expiry exists only as `expires_in` in the OLP token response (section 5.4.3) |
| `dnr:scope` (text, voice, likeness) | RSL usage values describe what an AI does (train, input, index), not which part of a person it uses |
| `dnr:consentToken` | The on-chain record (CAIP-2 chain id plus token id) |
| `dnr:heirQuorum` | RSL has no heirs or quorum |
| `dnr:deathTrigger` | RSL has no concept of the licensor dying |
| `dnr:access = summoning-pass` | Access is granted per pass, not per crawler |

## Import

1. If the document carries the DNR extension, scopes, audience, purpose and expiry come from it exactly. Heirs, quorum and death proof are never imported: the person sets those themselves.
2. Plain RSL (no DNR extension) is mapped conservatively, with a warning for each guess:
   - any of `all`, `ai-all` or `ai-input` prohibited, or a permits list without them → DO_NOT_RESURRECT;
   - otherwise → FAMILY_ONLY (RSL cannot say "family", so the narrower choice);
   - commercial is used only if explicitly permitted and not prohibited, otherwise PRIVATE;
   - scopes default to `text`;
   - payment terms are ignored.
3. The parser accepts the subset RSL uses (elements, attributes, text, CDATA, comments) and refuses DTDs, so entity tricks are impossible.
