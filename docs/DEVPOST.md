# Devpost submission: Do Not Resurrect

Copy each part into the matching Devpost field.

---

## About the project

(Paste everything between the two lines below into "About the project".)

---

## Inspiration

Companies already sell chatbots built from a dead person's messages. You upload a mother's texts, and a few minutes later something answers in her voice. Nobody asked her.

Today the answer to "may this AI imitate her?" belongs to whoever has her old messages. We wanted it to belong to her, written down while she was alive, enforced after she is gone, and switchable off by the people she trusted. Kiroween's Frankenstein category fit a little too well: this is a project about deciding, in advance, whether you may be stitched back together.

## What it does

**Do Not Resurrect (DNR)** is a consent layer for AI after death.

1. **Write your rules while you're alive.** Sign in with an email, no wallet or crypto knowledge needed. Choose what an AI may use (your writing, your voice, your likeness), who may talk to it (family only, or anyone), and for what (private or commercial). Or choose *Do Not Resurrect*, and nobody ever can. Name your heirs and how many must agree, say 2 of 3. The rules live on chain as a soulbound token nobody can quietly edit.
2. **Seal your memories.** Text and a recording of your own voice are encrypted in your browser. The keys are held under an on-chain rule: they are released only to someone holding a valid pass, checked at that moment.
3. **A heartbeat.** While you live, you check in. Miss the window and your heirs can light their candles. Optionally, an independent registrar must also confirm the death, and you get a window to object.
4. **Heirs grant a pass.** After death, heirs approve a time-limited *summoning pass* for one person or app, within your rules and never beyond them.
5. **The séance.** The pass holder talks to a persona built only from what you sealed. Replies can be spoken in your own voice, and every one is labelled as a synthetic recreation under that pass.
6. **Revoke.** Any single heir can blow out the candle. The persona stops mid-sentence, and the memories can no longer be decrypted.

**For AI builders**, DNR ships an MCP server (`npx -y do-not-resurrect-mcp`). Before an assistant imitates anyone, it can ask *"may I recreate person #4 for a private chat?"* and get an answer read straight from the public contracts, with no account and no API key.

Optional layers, each behind a feature flag:

- **Private rules:** only a commitment goes on chain. Heirs prove in zero knowledge that a pass fits the rules.
- **Own voice:** an open-source zero-shot model speaks replies in the owner's recorded voice. No voice model is trained or stored.
- **Provenance:** every voice reply carries C2PA Content Credentials ("AI-generated", which pass, which person). Its hash is recorded on chain while the pass is valid, and anyone can check a recording at `/verify-recording`.
- **Post-quantum consent:** the owner can sign their rules with ML-DSA (FIPS 204), and anyone can verify the signature publicly.
- **Death proof:** a registrar's attestation on the Ethereum Attestation Service, plus a challenge window.
- **Estate wallet:** commercial passes pay fees into an ERC-6551 account the heirs withdraw from.
- **Decentralised storage:** ciphertext pinned to IPFS, with the index CID kept on chain.
- **Gasless:** EIP-7702 sponsored transactions through Privy.
- **RSL 1.0 interop** and an **installable PWA**.

## How we built it

**Kiro was the workshop.** Every feature started as a spec in `.kiro/specs`, sixteen of them, from the consent token to the installable app. Each has requirements written as EARS acceptance criteria ("WHEN an heir revokes a pass, THE SYSTEM SHALL…") and numbered correctness properties. Those properties became the tests: Foundry fuzz and invariant suites for the contracts, Noir tests for the circuit, and end-to-end tests that run on Sepolia.

Five **steering files** kept every session on the same rails:

- `product.md` (what DNR is and is not)
- `tech.md` (the locked stack and hard-won notes such as gas limits)
- `structure.md`
- `contracts-security.md` (checks-effects-interactions, no `tx.origin`, revocation wins)
- `ui-theme.md` (the candlelit churchyard design system)

Four **agent hooks** did the chores nobody remembers:

- **Solidity Guard** formats and tests contracts on every save.
- **ABI Sync** regenerates the ABIs for the app and the MCP server when a contract changes.
- **Feature Flags Guard** runs the end-to-end suite with every flag on and every flag off.
- **Devlog** keeps a running log.

`.kiro/settings/mcp.json` plugs DNR's own MCP server back into Kiro, so the editor can ask the same consent questions an AI app would.

The creature itself:

- **Contracts:** Solidity 0.8.28 and Foundry on Ethereum Sepolia.
  - `ConsentToken` is ERC-721 plus ERC-5192 soulbound. It holds the rules, heirs, heartbeat and N-of-M death attestation.
  - `SummoningPass` handles proposals, approvals and revocation.
  - `EstateAccount` is an ERC-6551 account.
  - `DnrRegistry` holds vault indexes and recording provenance.
  - Death proofs and post-quantum anchors are EAS attestations.
- **Zero knowledge:** a Noir circuit proves a pass request fits Poseidon-committed rules. The UltraHonk verifier runs on chain, and proofs are generated in the browser with bb.js.
- **Vault:**
  - Memories are encrypted with AES-256-GCM in the browser.
  - Lighthouse Kavach holds the key shards under a `hasValidPass` condition with no owner.
  - Ciphertext is pinned to IPFS through Pinata, with Supabase as a cache.
- **App:**
  - Built with Next.js 14, wagmi and viem.
  - Privy embedded wallets sign people in by email.
  - A Gemini persona streams the séance and re-checks the pass on chain every two seconds.
  - Upstash stores single-use nonces.
- **Voice and provenance:** Chatterbox (Resemble AI, MIT licence) speaks replies zero-shot from the sealed sample. `@contentauth/c2pa-node` signs each reply.
- **Post-quantum:** ML-DSA-65 via `@noble/post-quantum`, anchored on EAS.

## Challenges we ran into

- **Making revocation actually win.** Public RPC endpoints are load-balanced across nodes that can be a block behind. A just-revoked pass could look valid to one node and keep the persona talking. The séance now asks two independent providers. Any provider that says "revoked" ends it at once, and "valid" needs both to agree. Revocation silences the voice within about a block.
- **Gas on a real testnet.** Sepolia charged far more than our local tests predicted: a threshold-1 pass proposal that mints measured about 2.1M gas against about 1.4M locally. Calls that cross a threshold now carry fixed, measured gas limits, because a lagging node's estimate prices the cheap path.
- **Browser proofs that the chain accepts.** The newest Barretenberg command-line tool isn't published to npm, so its verifier would not match proofs made by bb.js in the browser. We generate the Solidity verifier from the exact library that proves, and keep circuit, verifier and test fixture in one build step.
- **Free tiers, everywhere.**
  - The full Gemini Flash free tier allows 20 requests a day.
  - One RPC provider dropped Sepolia from its free plan mid-build.
  - Hugging Face's anonymous GPU quota ran out during testing.
  - The audit page fired so many lookups that the log provider rate-limited it, and the page showed an empty book instead of saying it was busy.

  Each one became a retry, a fallback, or an honest error message.
- **Keeping the core demo working while adding ten features.** Every Phase 2 feature sits behind a flag. The end-to-end suite runs the whole story with every flag on and with every flag off, against real Sepolia, Kavach and IPFS.

## Accomplishments that we're proud of

- The revoke moment. One heir presses and holds, and the persona stops mid-word on the other half of the screen (`/demo`).
- A real zero-knowledge path from browser to chain: private rules, a proof made on the heir's device, verified by an UltraHonk contract.
- Recordings that carry their own consent: C2PA credentials, an on-chain record made only while the pass was valid, and a public page that catches a single changed byte.
- Tests on a real network:

  | Suite | Result |
  |---|---|
  | Foundry tests | 138 passing |
  | Web unit tests | 106 passing |
  | MCP server tests | 16 passing |

  The end-to-end suite runs the full story, including death proof, post-quantum signing, private rules and own voice, live on Sepolia.
- A grieving family should not need a crypto wallet. Email sign-in, sponsored gas, and plain words throughout.

## What we learned

- Writing the requirements first, as properties, paid for itself. The bugs we found late were the ones no spec had named.
- "Eventually consistent" is a security problem when the thing being made consistent is a revocation.
- Proof systems, signing libraries and verifiers have to come from the same version, and the build should enforce it.
- Honest limits make a better product. The vault is still classical cryptography. The post-quantum signature protects the record of consent, not the data, and the app says so.

## What's next for Do Not Resurrect

- A production signing certificate from a C2PA trust-list authority, and a self-hosted voice model, so no third party ever hears a sample.
- Registrar partnerships (notaries, civil registries) for death proofs.
- Mainnet, after an external audit.
- An open standard: a consent check that every AI platform runs before it imitates a real person.

---

## Built with (tags, up to 25)

kiro, solidity, foundry, ethereum, sepolia, erc-721, erc-6551, ethereum-attestation-service, noir, zero-knowledge, next.js, typescript, react, tailwindcss, wagmi, viem, privy, lighthouse-kavach, ipfs, pinata, supabase, gemini, c2pa, model-context-protocol, post-quantum-cryptography

## "Try it out" links

- YOUR-VERCEL-URL (your deployed site; dnr.vercel.app belongs to another project)
- YOUR-VERCEL-URL/demo
- https://github.com/kapish505/DNR
- https://www.npmjs.com/package/do-not-resurrect-mcp

## Image gallery (3:2, up to 15)

Suggested captures, at 1200×800 or larger:

1. `web/public/brand/dnr-thumbnail.png` (the thumbnail)
2. Landing hero: the lit candle and headline
3. Write your rules: the create page with candle choices and the headstone preview
4. Heartbeat: the ECG line and countdown ring on a live token
5. Heirs light candles: the attest page
6. The headstone: a deceased token's rules as an epitaph
7. `/demo`: estate and séance side by side, mid-revoke
8. Book of the Dead: the public ledger
9. Private rules: "Proving it fits their rules…" in the heir's proposal form
10. `/verify-recording`: a recording checked as a summoning
11. "Built with": the anatomy plate

## Demo video (YouTube, judged on the first 3 minutes)

- 0:00 to 0:20: the problem. Chatbots of dead people exist; nobody asked them.
- 0:20 to 1:10: write rules, seal a memory and your voice, heartbeat flatlines, heirs light candles, headstone.
- 1:10 to 2:00: grant a pass, séance in the owner's own voice, then revoke on `/demo` and watch it stop mid-sentence.
- 2:00 to 2:40: an MCP call from an AI app ("Refused"), `/verify-recording`, and the Kiro specs, steering and hooks.
- 2:40 to 3:00: the one line: your heirs, not AI companies, decide if you come back.

---

# Additional info (for judges and organisers)

## Sponsor / special prizes

Enter only what you qualify for:

- **Category:** Frankenstein (already selected).
- **Best Startup Project:** only if you are founding this as a startup. It needs your LinkedIn and a startup website (`docs/STARTUP.md` has the pitch material).
- **Best Ghost of Kiroween Past:** only if you registered for Kiroween 2025 (it will be verified).
- **Best Student Project: Frankenstein:** only if you are a student. It needs your LinkedIn, student email, year, degree and school.
- **Best Kiro Crew App:** does not apply. DNR is not a Kiro Crew app.
- **Bonus Blog Prize / Social Blitz Prize:** only once you have published the post. The social post must start with #KiroweenHackathon26.

## Public GitHub repo URL

https://github.com/kapish505/DNR

Before submitting, commit and push everything. The repo on GitHub has only specs 1 to 5 and none of the Phase 2 work. The MIT licence and the root `/.kiro` folder are already in place, and `.kiro` is not ignored.

## Working demo URL

YOUR-VERCEL-URL

## Testing instructions

```text
Live on Ethereum Sepolia testnet. No wallet, extension or crypto needed.

Quickest look (no sign-in):
- /demo shows the estate and the séance side by side; revoking the pass silences the persona on one screen.
- /audit ("Book of the Dead") is the public on-chain ledger.
- /consent/18 is a record whose owner has died (headstone); /consent/19 is a living record with a heartbeat.
- /verify/15 checks a post-quantum (ML-DSA) consent signature.
- /verify-recording checks a voice recording's C2PA Content Credentials.

Full flow (about 3 minutes):
1. "Sign in with email" (any address; a one-time code is emailed). The app creates a wallet and sends it testnet gas.
2. "Write your rules": pick what may be used, the audience, the purpose and two heirs (two more email accounts, or any 0x addresses).
3. The heartbeat interval in the demo is 60 seconds. Let it lapse.
4. Sign in as each heir and attest: the record becomes a headstone.
5. As an heir, open the estate and grant a pass to a third address.
6. As the pass holder, open the séance and talk to the persona.
7. As any heir, revoke: the persona stops mid-sentence.

For AI apps: npx -y do-not-resurrect-mcp exposes check_consent, verify_pass, fetch_memories and export_rules_odrl, read from the public contracts.

Contracts (all source-verified on Etherscan):
ConsentToken 0x1e69794e742D031a1536c7d037bd303aA28DD510
SummoningPass 0xfC5E26304B5Bb76BfAF896818e5C85eC343C73ae
DnrRegistry 0xAFfF96E7BB6cE2181c8a13BEAE9D0f1D54c69a50
PrivateRulesVerifier 0x0A6fdeD21a9C9a3Afb7Ac43cB393ae4c28fD5Bb6

Free services behind it (Gemini, the Hugging Face voice model, public RPCs) can be briefly rate-limited. If a reply or a voice is slow, try again in a minute.
```

## How the project meets the main technology requirement (Kiro)

```text
DNR is organised around Kiro's spec-driven workflow. Everything below is in the public repo under /.kiro.

Specs (.kiro/specs, 16 features): each feature, from the consent token to the installable app, has a requirements document with EARS acceptance criteria ("WHEN …, THE SYSTEM SHALL …") and numbered correctness properties, plus a design. The properties are what the tests check: Foundry fuzz and invariant suites for the contracts (138 tests), Noir tests and an exhaustive rule-by-request test for the zero-knowledge circuit, and end-to-end tests run live on Sepolia.

Steering (.kiro/steering, 5 files):
- product.md: what DNR is and is not
- tech.md: the locked stack and measured gas limits
- structure.md: repository layout
- contracts-security.md: checks-effects-interactions, no tx.origin, revocation always wins
- ui-theme.md: the candlelit churchyard design system

Agent hooks (.kiro/hooks, 4):
- Solidity Guard: formats and runs the contract tests when a .sol file is saved
- ABI Sync: regenerates the ABIs for the web app and the MCP server when a contract changes
- Feature Flags Guard: runs the end-to-end suite with every Phase 2 flag on and every flag off
- Devlog: appends a development log entry

MCP (.kiro/settings/mcp.json): DNR's own MCP server (do-not-resurrect-mcp on npm) is connected to Kiro, with check_consent, verify_pass and export_rules_odrl auto-approved. The editor can ask the same consent questions an AI app would.
```

Before you paste this, make sure it matches what you actually did in Kiro. The files are all real. But this field asks how you used Kiro, so if some of them were written outside Kiro, describe how you used Kiro instead of implying it produced everything. Don't list custom agents, powers or Kiro's own property-based testing feature: DNR didn't use them.

## Pre-existing code or work

```text
New project, started on 14 November 2026 (first commit) for Kiroween.

Standard libraries and frameworks only: OpenZeppelin Contracts and forge-std (Foundry); the Noir poseidon library; Next.js, wagmi, viem, Tailwind; Privy, Lighthouse Kavach, Pinata, Supabase, Upstash and Gemini SDKs and APIs; @aztec/bb.js and @noir-lang/noir_js; @noble/post-quantum; @contentauth/c2pa-node; @gradio/client calling Resemble AI's open-source Chatterbox model on Hugging Face. The Solidity zero-knowledge verifier is generated by bb.js from our own circuit.

No boilerplate or starter kit beyond the default Next.js and Foundry project setup.
```

If you used AI coding assistants other than Kiro, this is the field to say so. A truthful line is safer than an omission a judge could find in the code or history.
