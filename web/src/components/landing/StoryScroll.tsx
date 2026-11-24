"use client";

import { useEffect, useRef, useState } from "react";
import { ECGLine } from "@/components/svg/ECGLine";
import { CountdownRing } from "@/components/svg/CountdownRing";
import { Candle } from "@/components/svg/Candle";
import { Headstone } from "@/components/svg/Headstone";
import { cn } from "@/lib/utils";

const CHAPTERS = [
  {
    numeral: "I",
    title: "Ana writes her rules",
    body: "At 61, between her will and a list of what to plant in spring, Ana decides what an AI may do with her. It may use her words. Her voice is for family only, her face is off limits, and nothing may be sold.",
  },
  {
    numeral: "II",
    title: "Her heartbeat keeps them sealed",
    body: "Every so often her phone asks: still here? One tap. While she keeps answering, nobody can open anything.",
  },
  {
    numeral: "III",
    title: "Then one day, no answer",
    body: "A missed heartbeat proves nothing on its own. People lose phones. So the system waits for the people who would actually know.",
  },
  {
    numeral: "IV",
    title: "Her family confirms it",
    body: "Ana named three heirs; two must agree. Each confirmation lights a candle. The second turns her consent into a headstone, with her rules as the epitaph.",
  },
  {
    numeral: "V",
    title: "Mira asks to hear her",
    body: "Her daughter receives a summoning pass: text only, seven days, hers alone. With it, Ana's sealed memories open.",
  },
  {
    numeral: "VI",
    title: "Anyone she trusted can say stop",
    body: "When it stops feeling right, her son Leo revokes the pass. The candle goes out mid-sentence, and Ana's words end where they were.",
  },
];

function RulesScene() {
  const rows = [
    ["Words", "Allowed", true],
    ["Voice", "Family only", true],
    ["Likeness", "Never", false],
    ["Purpose", "Private", true],
    ["Heirs", "Mira, Leo, Sam: 2 of 3", true],
  ] as const;
  return (
    <div className="w-full max-w-md">
      <p className="eyebrow">Consent token, sealed while alive</p>
      <ul className="mt-4 divide-y divide-bone/[0.08] rounded-2xl border border-bone/[0.08] bg-ash-900">
        {rows.map(([k, v, on], i) => (
          <li
            key={k}
            className="flex items-center justify-between px-5 py-3 animate-ink"
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <span className="text-sm text-ash-400">{k}</span>
            <span className={cn("font-display text-xl", on ? "text-bone" : "text-ash-400 line-through")}>{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeartbeatScene({ alive }: { alive: boolean }) {
  const [p, setP] = useState(0.2);
  useEffect(() => {
    if (!alive) {
      setP(1);
      return;
    }
    const id = window.setInterval(() => setP((x) => (x >= 0.8 ? 0.08 : x + 0.06)), 600);
    return () => window.clearInterval(id);
  }, [alive]);
  return (
    <div className="w-full max-w-md">
      <p className="eyebrow">{alive ? "Alive: last heartbeat 12 seconds ago" : "Heartbeat missed: 61 seconds"}</p>
      <div className="mt-4 flex items-center gap-6 rounded-2xl border border-bone/[0.08] bg-ash-900 p-6">
        <ECGLine isAlive={alive} className="h-16 flex-1" />
        <CountdownRing progress={p} className="h-24 w-24 shrink-0" />
      </div>
      <p className={cn("mt-4 text-sm", alive ? "text-ash-400" : "text-bone")}>
        {alive ? "Sealed: no heir can attest while she answers." : "Heirs may now attest. Nothing opens until they do."}
      </p>
    </div>
  );
}

function AttestScene() {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    setLit(0);
    const a = window.setTimeout(() => setLit(1), 500);
    const b = window.setTimeout(() => setLit(2), 1400);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, []);
  return (
    <div className="flex w-full max-w-lg items-end justify-center gap-5 sm:gap-8">
      <div className="flex flex-col items-center">
        <div className="flex items-end gap-4 sm:gap-6">
          {["Mira", "Leo", "Sam"].map((name, i) => (
            <div key={name} className="flex flex-col items-center gap-2">
              <Candle lit={i < lit} className="h-20 w-10 sm:h-24 sm:w-12" />
              <span className="text-xs text-ash-400">{name}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 font-display text-xl text-bone">{lit} of 2 required</p>
      </div>
      <div
        className={cn(
          "transition-[transform,opacity] duration-500 ease-quiet",
          lit >= 2 ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        )}
      >
        <Headstone
          epitaph={["Ana Varga", "Words: yes", "Voice: family", "Likeness: never", "Private only"]}
          className="h-52 w-36 shrink-0 sm:h-60 sm:w-44"
        />
      </div>
    </div>
  );
}

function SeanceScene({ revoked }: { revoked: boolean }) {
  return (
    <div className="w-full max-w-md">
      <div className="flex items-center justify-between rounded-t-2xl border border-b-0 border-bone/[0.08] bg-ash-800 px-5 py-3">
        <div>
          <p className="font-mono text-xs text-ash-400">Summoning pass #0</p>
          <p className="text-sm text-bone">Mira · text · 7 days</p>
        </div>
        <Candle lit={!revoked} flameHeight={0.8} className="h-14 w-7" />
      </div>
      <div className="space-y-3 rounded-b-2xl border border-bone/[0.08] bg-ash-900 p-5">
        <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-bone/10 px-4 py-2.5 text-sm text-bone">
          Do you remember the lake house?
        </p>
        <div
          className={cn(
            "max-w-[90%] rounded-xl rounded-bl-sm border border-bone/10 bg-ash-800 px-4 py-3",
            revoked && "animate-fade-to-ash"
          )}
        >
          <p className="font-display text-lg leading-snug text-bone">
            {"Every August. You would not go near the dock until you were nine, and then you would not come out of the water."
              .split(" ")
              .map((w, i) => (
                <span key={i} className="animate-ink" style={{ animationDelay: `${i * 40}ms` }}>
                  {w}{" "}
                </span>
              ))}
          </p>
          <p className="mt-2 text-xs text-ash-400">Synthetic recreation, consented under Pass #0</p>
        </div>
        {revoked ? (
          <p className="pt-2 text-center text-xs text-ash-400 animate-ink">
            Pass revoked by Leo · the voice is silent
          </p>
        ) : (
          <div className="flex items-center gap-2 pt-2" aria-hidden="true">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber" />
            <span className="text-xs text-ash-400">Ana is writing</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Scene({ step }: { step: number }) {
  switch (step) {
    case 0:
      return <RulesScene />;
    case 1:
      return <HeartbeatScene alive />;
    case 2:
      return <HeartbeatScene alive={false} />;
    case 3:
      return <AttestScene />;
    case 4:
      return <SeanceScene revoked={false} />;
    default:
      return <SeanceScene revoked />;
  }
}

export function StoryScroll() {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const p = Math.min(1, Math.max(0, -rect.top / total));
      setProgress(p);
      setStep(Math.min(CHAPTERS.length - 1, Math.floor(p * CHAPTERS.length)));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const jump = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const total = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: el.offsetTop + (total * (i + 0.5)) / CHAPTERS.length, behavior: "smooth" });
  };

  const chapter = CHAPTERS[step];

  return (
    <section id="story" ref={ref} className="relative" style={{ height: `${CHAPTERS.length * 100}vh` }}>
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden">
        <div className="container grid items-center gap-10 pt-16 lg:grid-cols-[auto_1fr_1fr] lg:gap-16">
          {/* chapter rail */}
          <ol className="hidden flex-col gap-3 lg:flex" aria-label="Chapters">
            {CHAPTERS.map((c, i) => (
              <li key={c.numeral}>
                <button
                  onClick={() => jump(i)}
                  aria-current={i === step ? "step" : undefined}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-lg border font-mono text-xs transition-colors duration-150",
                    i === step
                      ? "border-amber/60 bg-amber/10 text-amber"
                      : i < step
                        ? "border-bone/30 text-bone/60"
                        : "border-bone/[0.08] text-ash-600"
                  )}
                >
                  {c.numeral}
                </button>
              </li>
            ))}
          </ol>

          {/* chapter text */}
          <div className="order-2 lg:order-none" aria-live="polite">
            <p className="eyebrow">Chapter {chapter.numeral} of VI</p>
            <h2 key={`t-${step}`} className="mt-4 text-display-lg text-bone animate-rise">
              {chapter.title}
            </h2>
            <p key={`b-${step}`} className="mt-6 max-w-lg text-lg leading-relaxed text-ash-200 animate-ink">
              {chapter.body}
            </p>
            <div className="mt-10 h-px w-full max-w-lg bg-bone/10">
              <div className="h-px origin-left bg-amber" style={{ transform: `scaleX(${progress})` }} />
            </div>
          </div>

          {/* the product, playing the story */}
          <div className="order-1 flex min-h-[340px] items-center justify-center lg:order-none lg:min-h-[520px]">
            <div key={step} className="flex w-full justify-center animate-rise">
              <Scene step={step} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
