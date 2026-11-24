import { Reveal } from "@/components/site/Reveal";

const STEPS = [
  {
    numeral: "I",
    title: "Write your rules",
    human: "Words, voice, likeness; family or anyone; private or commercial; and a date when it all expires.",
    tech: "A consent token, soulbound to you while you live (ERC-721 + ERC-5192).",
  },
  {
    numeral: "II",
    title: "Keep a heartbeat",
    human: "An occasional check-in proves you are alive. While it beats, nothing can be opened.",
    tech: "Configurable interval, 60 seconds in demo mode. Each beat cancels any pending attestation.",
  },
  {
    numeral: "III",
    title: "Your heirs confirm",
    human: "If the beat stops, the people you named must agree before anything changes.",
    tech: "M-of-N attestation. The token moves to estate custody and cannot be sold.",
  },
  {
    numeral: "IV",
    title: "Grant a pass",
    human: "Heirs grant a time-limited pass to one person, within your rules, and can revoke it at any moment.",
    tech: "isValid() on-chain is the single source of truth. The vault key is released only while it holds.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="relative py-32 sm:py-40">
      <div className="container">
        <Reveal>
          <p className="eyebrow">How it works</p>
          <h2 className="mt-4 max-w-3xl text-display-lg text-bone">
            Four steps, <span className="text-ash-200">from your rules to a summoning pass</span>
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-bone/[0.08] bg-bone/[0.08] sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.numeral} delay={i * 50} className="relative bg-ash-900 p-6 sm:p-8">
              <span className="font-mono text-sm text-ash-400">{s.numeral}</span>
              <h3 className="mt-4 text-3xl text-bone">{s.title}</h3>
              <p className="mt-3 leading-relaxed text-ash-200">{s.human}</p>
              <p className="mt-6 border-t border-bone/[0.08] pt-4 font-mono text-xs leading-relaxed text-ash-400">
                {s.tech}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
