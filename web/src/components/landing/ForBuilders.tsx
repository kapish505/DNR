"use client";

import { WrittenInView } from "@/components/motion/Written";
import { useEffect, useState } from "react";
import { Reveal } from "@/components/site/Reveal";
import { BatRoost } from "@/components/spooky/BatRoost";

/** Types a line out character by character, the way an agent's tool call arrives. */
function Typed({ text, speed = 22 }: { text: string; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(text.length);
      return;
    }
    setN(0);
    const id = window.setInterval(() => {
      setN((k) => {
        if (k >= text.length) {
          window.clearInterval(id);
          return k;
        }
        return k + 1;
      });
    }, speed);
    return () => window.clearInterval(id);
  }, [text, speed]);
  return (
    <>
      <span aria-hidden="true">{text.slice(0, n)}</span>
      <span aria-hidden="true" className={n < text.length ? "typed-caret" : "hidden"} />
      <span className="sr-only">{text}</span>
    </>
  );
}

const EXCHANGES = [
  {
    call: `check_consent({ tokenId: "0", purpose: "commercial", scope: "voice" })`,
    reply: `{ "allowed": false, "reason": "purpose_exceeds_consent" }`,
    verdict: "Refused",
  },
  {
    call: `verify_pass({ passId: "0" })`,
    reply: `{ "valid": false, "reason": "revoked" }`,
    verdict: "Silenced",
  },
  {
    call: `check_consent({ tokenId: "7", purpose: "private", scope: "text" })`,
    reply: `{ "allowed": true, "reason": "consent_granted" }`,
    verdict: "Permitted",
  },
];

const TOOLS = [
  ["check_consent", "May I recreate this person, for this purpose, in this form?"],
  ["verify_pass", "Is this summoning pass valid right now?"],
  ["fetch_memories", "Read the sealed memories a valid pass allows, decrypted locally."],
  ["export_rules_odrl", "The person's rules as an ODRL policy, for lawyers and other systems."],
];

export function ForBuilders() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((x) => (x + 1) % EXCHANGES.length), 5200);
    return () => window.clearInterval(id);
  }, []);
  const ex = EXCHANGES[i];

  return (
    <section id="builders" className="relative py-32 sm:py-40">
      <div className="container grid grid-cols-1 items-center gap-14 lg:grid-cols-2">
        <Reveal>
          <p className="eyebrow">For AI builders</p>
          <h2 className="mt-4 text-display-lg text-bone">
            <WrittenInView text="One call before you" pace={90} />{" "}
            <WrittenInView className="text-ember" text="speak for the dead" pace={110} delay={450} />
          </h2>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ash-200">
            Any assistant that speaks MCP can ask before it imitates someone. The answer is read from the
            chain, so it changes the moment a family revokes a pass.
          </p>
          <ul className="mt-8 space-y-3">
            {TOOLS.map(([name, what]) => (
              <li key={name} className="flex gap-4">
                <code className="shrink-0 rounded-md border border-bone/10 bg-ash-800 px-2 py-1 font-mono text-xs text-bone">
                  {name}
                </code>
                <span className="text-sm leading-relaxed text-ash-200">{what}</span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal delay={60}>
          <div className="relative">
          <BatRoost className="absolute -top-6 right-10 z-10" />
          <div className="relative overflow-hidden rounded-2xl border border-bone/[0.08] bg-ash-900">
            <div className="flex items-center gap-2 border-b border-bone/[0.08] px-5 py-3">
                                                        <span className="font-mono text-xs text-ash-400">dnr-mcp-server · stdio</span>
            </div>
            <div key={i} className="space-y-4 p-6 font-mono text-[0.8rem] leading-relaxed">
              <p className="text-ash-200">
                <span className="text-ash-600">→ </span>
                <Typed text={ex.call} />
              </p>
              <p className="animate-ink text-bone" style={{ animationDelay: "1500ms" }}>
                <span className="text-ash-600">← </span>
                {ex.reply}
              </p>
              <p
                className="seal-in pt-2 font-display text-4xl text-ember"
                style={{ animationDelay: "2000ms" }}
              >
                {ex.verdict}
              </p>
            </div>
            <div className="flex gap-1.5 px-6 pb-5" aria-hidden="true">
              {EXCHANGES.map((_, j) => (
                <span key={j} className={`h-0.5 flex-1 rounded ${j === i ? "bg-bone/60" : "bg-bone/10"}`} />
              ))}
            </div>
          </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
