"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { WrittenInView } from "@/components/motion/Written";
import { cn } from "@/lib/utils";
import { Marionette } from "@/components/spooky/Marionette";

type PartId = "brain" | "voice" | "scar" | "heart" | "skeleton" | "nerves" | "skin" | "hands";

interface Organ {
  id: PartId;
  name: string;
  /** what the organ is, in one breath */
  line: string;
  facts: { term: string; body: ReactNode }[];
}

/** Every fact here is checked against the repo: package.json, foundry.toml, .kiro, forge test. */
const ORGANS: Organ[] = [
  {
    id: "brain",
    name: "The brain: Kiro",
    line: "Every organ below was planned before it was grown. Kiro kept the plans, the house rules and the reflexes.",
    facts: [
      {
        term: "Specs",
        body: (
          <>
            Sixteen specs in <code>.kiro/specs</code>, from the consent token to the installable app, each with its own
            requirements and design. Most write their acceptance criteria as EARS (&ldquo;WHEN&hellip;, THE SYSTEM
            SHALL&hellip;&rdquo;), and their numbered properties became the fuzz and invariant tests.
          </>
        ),
      },
      {
        term: "Steering",
        body: (
          <>
            Five steering files: <code>product.md</code>, <code>tech.md</code> (the locked stack),{" "}
            <code>structure.md</code>, <code>contracts-security.md</code> and <code>ui-theme.md</code>, the candlelit look
            you are reading by.
          </>
        ),
      },
      {
        term: "Hooks",
        body: (
          <>
            Four agent hooks. Solidity Guard formats and runs the contract tests on every <code>.sol</code> save; ABI
            Sync rebuilds the ABIs for the app and the MCP server; Feature Flags Guard runs the end-to-end suite with every
            flag on and every flag off; Devlog appends to the development log.
          </>
        ),
      },
      {
        term: "MCP",
        body: (
          <>
            <code>.kiro/settings/mcp.json</code> plugs DNR&apos;s own MCP server into Kiro, with <code>check_consent</code>,{" "}
            <code>verify_pass</code> and <code>export_rules_odrl</code> approved to run unasked.
          </>
        ),
      },
    ],
  },
  {
    id: "skeleton",
    name: "The bones: Ethereum Sepolia",
    line: "What everything else hangs from. Consent lives here, where nobody can quietly change it.",
    facts: [
      { term: "Solidity 0.8.28 + Foundry", body: <>138 tests across unit, fuzz and invariant suites, all passing.</> },
      { term: "ConsentToken", body: <>ERC-721, soulbound while its owner lives (ERC-5192): your rules, heartbeat and heirs.</> },
      { term: "SummoningPass", body: <>Time-limited, revocable passes that heirs grant within your rules.</> },
      { term: "EstateAccount", body: <>An ERC-6551 account bound to the token.</> },
      { term: "DnrRegistry", body: <>Companion records: where each vault index lives on IPFS, and the hash of every signed recording.</> },
      { term: "EAS attestations", body: <>The proof of death, and the anchor for the post-quantum signature.</> },
    ],
  },
  {
    id: "heart",
    name: "The heart: the sealed vault",
    line: "It keeps the memories, and it only beats for someone holding a valid pass.",
    facts: [
      { term: "AES-256-GCM", body: <>Memories are encrypted in your browser before anything leaves it.</> },
      { term: "Lighthouse Kavach", body: <>Holds the key in shards and releases them only while an on-chain condition holds.</> },
      { term: "IPFS via Pinata", body: <>Where the ciphertext lives, with Supabase as a cache in front of it.</> },
    ],
  },
  {
    id: "nerves",
    name: "The nerves: zero knowledge",
    line: "Your rules can stay private. The chain only learns that a request fits them.",
    facts: [
      {
        term: "Noir circuit",
        body: <>Proves a request is allowed by your committed rules (a Poseidon commitment) without revealing the rules.</>,
      },
      { term: "In the browser", body: <>Proofs are made on your device with noir_js 1.0.0 and bb.js 5.3.0; the rules and salt never leave it.</> },
      { term: "UltraHonk verifier", body: <>Checks every proof on chain before a pass can be proposed for a private token.</> },
    ],
  },
  {
    id: "scar",
    name: "The scar: post-quantum",
    line: "A patch sewn on for a future that can break today's signatures.",
    facts: [
      {
        term: "ML-DSA-65 (FIPS 204)",
        body: <>A post-quantum signature over the consent record, made with @noble/post-quantum 0.7.1 and anchored on chain through EAS.</>,
      },
    ],
  },
  {
    id: "voice",
    name: "The voice box",
    line: "How the persona speaks, and how anyone can tell it was allowed to.",
    facts: [
      { term: "Chatterbox", body: <>Resemble AI&apos;s open model (MIT licence), cloning zero-shot through its Hugging Face Space.</> },
      { term: "C2PA Content Credentials", body: <>Each generated recording is signed with @contentauth/c2pa-node and checkable at /verify-recording.</> },
      { term: "Gemini", body: <>Writes the persona&apos;s words from the memories a pass releases.</> },
    ],
  },
  {
    id: "skin",
    name: "The skin: the app you touch",
    line: "What a grieving family actually sees, so it has to be gentle and simple.",
    facts: [
      { term: "Next.js 14", body: <>With wagmi and viem for the chain.</> },
      { term: "Privy", body: <>Embedded wallets from an email address, with gas sponsored through EIP-7702.</> },
      { term: "Upstash Redis", body: <>Single-use nonces and rate limits shared across serverless instances.</> },
      { term: "PWA", body: <>Installable on a phone like an app.</> },
    ],
  },
  {
    id: "hands",
    name: "The hands: reaching other AI",
    line: "How the creature asks every other AI to keep its promise.",
    facts: [
      { term: "do-not-resurrect-mcp", body: <>An MCP server on npm: any assistant can check consent before it imitates someone.</> },
      { term: "RSL 1.0", body: <>Rules export to and import from Really Simple Licensing, and to ODRL for lawyers and other systems.</> },
    ],
  },
];

/**
 * Built with, as the Frankenstein category deserves: the creature's skeleton, hung from a hook.
 * Each organ is one part of the stack. Scroll to an organ and lightning strikes and that part
 * glows; tap a part of the skeleton to read about it.
 */
export function BuiltWith() {
  const [active, setActive] = useState<PartId>("brain");
  const [jolt, setJolt] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const items = Array.from(list.querySelectorAll<HTMLElement>("[data-organ]"));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setActive(e.target.getAttribute("data-organ") as PartId);
            setJolt((j) => j + 1);
          }
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    items.forEach((i) => io.observe(i));
    return () => io.disconnect();
  }, []);

  const pick = useCallback((id: PartId) => {
    document.getElementById(`organ-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  return (
    <section id="built-with" className="relative py-32 sm:py-44">
      <div className="container">
        <div className="max-w-3xl">
          <p className="text-base text-ash-200">Built with</p>
          <h2 className="mt-4 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[1.02] text-bone">
            <WrittenInView text="Anatomy of the creature" pace={120} />
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ash-200">
            DNR is sewn together from parts that were never made for each other. Here is the creature on the slab, organ by
            organ, and what each one is made of.
          </p>
        </div>

        <div className="mt-16 grid gap-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-20">
          {/* the plate stays on the slab while you read */}
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Marionette
              active={active}
              onPick={pick}
              strike={jolt}
              className="mx-auto h-[min(80vh,640px)] w-[min(100%,320px)] lg:w-[min(100%,360px)]"
            />
            <p className="mt-2 text-center font-display text-lg italic text-ash-400">
              Plate I. {ORGANS.find((o) => o.id === active)?.name}
            </p>
            <p className="mt-1 text-center text-sm text-ash-400">Grab a bone and fling it. Tap an organ to read about it. Then shatter it.</p>
          </div>

          <ol ref={listRef} className="space-y-24">
            {ORGANS.map((o) => (
              <li key={o.id} id={`organ-${o.id}`} data-organ={o.id} className="scroll-mt-32">
                <h3 className={cn("text-[clamp(2rem,3.2vw,2.75rem)] leading-tight transition-colors duration-500", active === o.id ? "text-bone" : "text-ash-400")}>
                  {o.name}
                </h3>
                <p className="mt-3 max-w-xl font-display text-xl italic leading-snug text-ash-200">{o.line}</p>
                <dl className="mt-6 space-y-4 border-l border-amber/30 pl-5">
                  {o.facts.map((f) => (
                    <div key={f.term}>
                      <dt className="font-mono text-xs text-amber/90">{f.term}</dt>
                      <dd className="anatomy-fact mt-1 max-w-xl leading-relaxed text-ash-200">{f.body}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
