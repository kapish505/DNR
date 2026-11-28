"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ECGLine } from "@/components/svg/ECGLine";
import { CountdownRing } from "@/components/svg/CountdownRing";
import { Candle } from "@/components/svg/Candle";
import { Headstone } from "@/components/svg/Headstone";
import { Smoke } from "@/components/svg/Smoke";
import { Written } from "@/components/motion/Written";
import { useInView } from "@/components/motion/hooks";
import { cn } from "@/lib/utils";

const CHAPTERS = [
  {
    numeral: "I",
    title: "Ana writes her rules",
    body: "At 61, between her will and a list of what to plant in spring, Ana decides what an AI may do with her. It may use her words. Her voice is for family only, her face is off limits, and nothing may be sold.",
    chain: "On-chain: a consent token, soulbound to Ana while she lives (ERC-721 + ERC-5192).",
  },
  {
    numeral: "II",
    title: "Her heartbeat keeps them sealed",
    body: "Every so often her phone asks: still here? One tap. While she keeps answering, nobody can open anything.",
    chain: "On-chain: each heartbeat cancels any pending attestation. 60 seconds in demo mode.",
  },
  {
    numeral: "III",
    title: "Then one day, no answer",
    body: "A missed heartbeat proves nothing on its own. People lose phones. So the system waits for the people who would actually know.",
    chain: "On-chain: the beat is overdue, so her heirs may attest. Nothing unlocks yet.",
  },
  {
    numeral: "IV",
    title: "Her family confirms it",
    body: "Ana named three heirs; two must agree. Each confirmation lights a candle. The second turns her consent into a headstone, with her rules as the epitaph.",
    chain: "On-chain: M-of-N attestation. The token moves to estate custody and cannot be sold.",
  },
  {
    numeral: "V",
    title: "Mira asks to hear her",
    body: "Her daughter receives a summoning pass: text only, seven days, hers alone. With it, Ana's sealed memories open.",
    chain: "On-chain: a summoning pass. The vault key is released only while isValid() holds.",
  },
  {
    numeral: "VI",
    title: "Anyone she trusted can say stop",
    body: "When it stops feeling right, her son Leo revokes the pass. The candle goes out mid-sentence, and Ana's words end where they were.",
    chain: "On-chain: the pass is revoked. The séance checks validity every two seconds and falls silent.",
  },
];
const N = CHAPTERS.length;

/* ---------- The scenes, inked onto the right-hand pages ----------
 * Every scene takes `start`: until its page is revealed it shows a blank page (or a resting
 * state), so nothing animates out of sight and nothing replays once read.
 */

function WaxSeal({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <path
        d="M40 4c6 0 9 4 14 5s10-1 13 4 1 10 4 15 7 7 7 12-4 8-5 13 1 10-4 13-10 1-15 4-7 7-14 7-9-4-14-5-10 1-13-4-1-10-4-15-7-7-7-12 4-8 5-13-1-10 4-13 10-1 15-4 8-7 14-7z"
        fill="#9C5A1E"
      />
      <circle cx="40" cy="40" r="25" fill="#B66A24" />
      <circle cx="40" cy="40" r="25" fill="none" stroke="#7A4314" strokeWidth="2" />
      <text x="40" y="47" textAnchor="middle" fontFamily="var(--font-engraved), Georgia, serif" fontSize="18" fill="#6A3A10">
        DNR
      </text>
    </svg>
  );
}

const PACE = 70;

function RulesScene({ start }: { start: boolean }) {
  const rows: [string, string, boolean][] = [
    ["Words", "allowed", true],
    ["Voice", "family only", true],
    ["Likeness", "never", false],
    ["Purpose", "private", true],
    ["Heirs", "Mira, Leo, Sam: two of three", true],
  ];
  return (
    <div className="relative w-full pb-6">
      <Written as="p" className="page-note" text="Entered in the register, sealed while she lives" start={start} pace={45} />
      <ul className="mt-5 space-y-3">
        {rows.map(([k, v, on], i) => (
          <li key={k} className="flex items-baseline gap-3 font-display text-[1.35rem]">
            <Written className="text-bone/90" text={k} start={start} delay={500 + i * 420} />
            <span aria-hidden="true" className={cn("rule-draw mb-1 flex-1 border-b border-dotted border-bone/25", start && "is-drawn")} style={{ transitionDelay: `${650 + i * 420}ms` }} />
            <Written
              className={on ? "italic text-bone" : "italic text-bone/45 line-through decoration-bone/40"}
              text={v}
              start={start}
              delay={800 + i * 420}
              pace={60}
            />
          </li>
        ))}
      </ul>
      {start && <WaxSeal className="seal-press absolute -bottom-28 right-2 h-24 w-24" />}
    </div>
  );
}

function HeartbeatScene({ alive, start }: { alive: boolean; start: boolean }) {
  const [p, setP] = useState(alive ? 0.2 : 1);
  useEffect(() => {
    if (!alive || !start) return;
    const id = window.setInterval(() => setP((x) => (x >= 0.8 ? 0.08 : x + 0.06)), 600);
    return () => window.clearInterval(id);
  }, [alive, start]);
  return (
    <div className="w-full">
      <Written
        as="p"
        className="page-note"
        text={alive ? "Still here: last beat twelve seconds ago" : "No answer: sixty-one seconds and counting"}
        start={start}
        pace={45}
      />
      <div className="mt-6 flex items-center gap-6">
        <ECGLine isAlive={alive} className="h-24 flex-1" />
        <CountdownRing progress={p} className="h-28 w-28 shrink-0" />
      </div>
      <Written
        as="p"
        className={cn("mt-8 font-display text-2xl italic", alive ? "text-bone/80" : "text-bone")}
        text={alive ? "Sealed. No heir can attest while she answers." : "The heirs may now attest. Nothing opens until they do."}
        start={start}
        delay={700}
        pace={PACE}
      />
    </div>
  );
}

function AttestScene({ start }: { start: boolean }) {
  const [lit, setLit] = useState(0);
  useEffect(() => {
    if (!start) return;
    const a = window.setTimeout(() => setLit(1), 700);
    const b = window.setTimeout(() => setLit(2), 1600);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
  }, [start]);
  return (
    <div className="flex w-full items-end justify-between gap-6">
      <div className="flex flex-col items-center">
        <div className="flex items-end gap-5">
          {["Mira", "Leo", "Sam"].map((name, i) => (
            <div key={name} className="flex flex-col items-center gap-2">
              <Candle lit={i < lit} className="h-24 w-12" />
              <span className="font-display text-base italic text-bone/70">{name}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 font-display text-2xl text-bone">{lit} of 2 confirmed</p>
      </div>
      <div
        className={cn(
          "transition-[transform,opacity] duration-1000 ease-quiet",
          lit >= 2 ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
        )}
      >
        {/* mounted only once it rises: the stone's weathering filters are the costliest paint in the book */}
        {lit >= 2 && (
          <Headstone
            epitaph={["Ana Varga", "Words: yes", "Voice: family", "Likeness: never", "Private only"]}
            className="h-[min(46vh,22rem)] w-[min(35vh,17rem)]"
          />
        )}
      </div>
    </div>
  );
}

function SeanceScene({ revoked, start }: { revoked: boolean; start: boolean }) {
  const reply = "Every August. You would not go near the dock until you were nine, and then you would not come out of the water.";
  return (
    <div className="relative w-full">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="page-note">Summoning pass no. 0</p>
          <p className="mt-1 font-display text-lg italic text-bone/75">Mira, text only, seven days</p>
        </div>
        <div className="relative">
          <Candle lit={!revoked} flameHeight={0.8} className="h-20 w-10" />
          {revoked && start && <Smoke className="absolute -top-8 left-1/2 h-12 w-12 -translate-x-1/2" />}
        </div>
      </div>
      <Written as="p" className="mt-6 block font-display text-xl italic text-bone/70" text="“Do you remember the lake house?”" start={start} pace={60} />
      <Written
        as="p"
        className={cn("mt-4 block font-display text-[1.65rem] leading-snug text-bone", revoked && start && "animate-fade-to-ash")}
        text={reply}
        start={start}
        delay={revoked ? 0 : 900}
        pace={revoked ? 0 : 85}
      />
      <p className="page-note mt-4">Synthetic recreation, consented under pass no. 0</p>
      {revoked && start && <span className="revoked-stamp absolute right-2 top-1/2">Revoked by Leo</span>}
    </div>
  );
}

function SceneFor({ i, start }: { i: number; start: boolean }) {
  switch (i) {
    case 0:
      return <RulesScene start={start} />;
    case 1:
      return <HeartbeatScene alive start={start} />;
    case 2:
      return <HeartbeatScene alive={false} start={start} />;
    case 3:
      return <AttestScene start={start} />;
    case 4:
      return <SeanceScene revoked={false} start={start} />;
    default:
      return <SeanceScene revoked start={start} />;
  }
}

/* ---------- Pages ---------- */

function TextPage({ i, start }: { i: number; start: boolean }) {
  const c = CHAPTERS[i];
  return (
    <div className="flex h-full flex-col">
      <p className="page-note">Chapter {c.numeral} of VI, the register of Ana Varga</p>
      <Written
        as="h3"
        className="mt-5 text-[clamp(2.1rem,3.2vw,3.3rem)] leading-[1.02] text-bone"
        text={c.title}
        start={start}
        delay={150}
        pace={110}
      />
      <Written
        as="p"
        className="mt-6 max-w-[34ch] font-display text-[1.2rem] leading-[1.55] text-bone/80"
        text={c.body}
        start={start}
        delay={150 + c.title.split(" ").length * 110 + 200}
        pace={55}
      />
      <p
        className={cn(
          "mt-auto border-l border-amber/50 pl-4 font-mono text-xs leading-relaxed text-amber/80 transition-opacity duration-700",
          start ? "opacity-100" : "opacity-0"
        )}
        style={{ transitionDelay: start ? `${400 + c.body.split(" ").length * 55 + c.title.split(" ").length * 110}ms` : "0ms" }}
      >
        {c.chain}
      </p>
    </div>
  );
}

function Paper({ side, children, className = "" }: { side: "left" | "right"; children: ReactNode; className?: string }) {
  return <div className={cn("book-paper", side === "left" ? "book-paper-left" : "book-paper-right", className)}>{children}</div>;
}

/* ---------- The book ---------- */

function useDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

/**
 * Ana's story, kept in a parish register lying open on a desk by candlelight.
 * Scrolling turns the pages: each leaf lifts off the spine and lands on the left, revealing
 * the next chapter. The left page is the chapter; the right page is what happened, inked in.
 * Ribbons along the top mark the six chapters. Phones get the pages one under another.
 */
export function StoryBook() {
  const desktop = useDesktop();
  return desktop ? <BookSpread /> : <BookPages />;
}

/**
 * Built like a real book, so nothing ever remounts: a base page on each side and one leaf per
 * page turn, all mounted once. Leaf k carries chapter k's scene on its front and chapter k+1's
 * text on its back. Scrolling only rotates the one leaf being turned, by writing its transform
 * directly (no CSS variable on the book, so the rest of the book is never restyled). Leaves
 * more than one turn away are hidden so the browser does not paint them.
 */
function BookSpread() {
  const sectionRef = useRef<HTMLElement>(null);
  const leafRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [i, setI] = useState(0);
  // the furthest text page and scene revealed so far: pages write themselves once, on first sight
  const [textSeen, setTextSeen] = useState(-1);
  const [sceneSeen, setSceneSeen] = useState(-1);
  const iRef = useRef(0);
  const seenRef = useRef({ text: -1, scene: -1 });

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let visible = false;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) onScroll();
    });
    io.observe(section);

    const reveal = (text: number, scene: number) => {
      if (text > seenRef.current.text) {
        seenRef.current.text = text;
        setTextSeen(text);
      }
      if (scene > seenRef.current.scene) {
        seenRef.current.scene = scene;
        setSceneSeen(scene);
      }
    };

    const measure = () => {
      frame = 0;
      const r = section.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      const x = Math.min(N - 0.0001, p * N);
      const idx = Math.floor(x);
      const f = x - idx;
      // the page rests for the first 55% of its stretch, then turns
      const t = idx >= N - 1 || still ? 0 : Math.min(1, Math.max(0, (f - 0.55) / 0.45));
      const turn = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      if (idx !== iRef.current) {
        // settle the leaf we just left fully open or fully closed
        const prev = leafRefs.current[iRef.current];
        if (prev) prev.style.transform = `rotateY(${idx > iRef.current ? -180 : 0}deg)`;
        iRef.current = idx;
        setI(idx);
      }
      const leaf = leafRefs.current[idx];
      if (leaf) {
        leaf.style.transform = `rotateY(${(-180 * turn).toFixed(2)}deg)`;
        const front = leaf.querySelector<HTMLElement>(".book-leaf-shade-front");
        const back = leaf.querySelector<HTMLElement>(".book-leaf-shade-back");
        if (front) front.style.opacity = String(Math.min(1, turn * 1.4));
        if (back) back.style.opacity = String(Math.min(1, (1 - turn) * 1.4));
      }
      if (r.top < window.innerHeight * 0.6) reveal(idx, turn > 0.15 ? idx + 1 : idx);
      if (turn > 0.5) reveal(idx + 1, idx + 1);
    };
    function onScroll() {
      if (!frame && visible) frame = requestAnimationFrame(measure);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const jump = (k: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const travel = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: el.offsetTop + (travel * (k + 0.2)) / N, behavior: "smooth" });
  };

  const last = i >= N - 1;
  const near = (k: number) => k >= i - 1 && k <= i + 1;

  return (
    <section id="story" ref={sectionRef} className="relative" style={{ height: `${N * 95}vh` }}>
      <div className="sticky top-0 flex h-[100svh] flex-col items-center justify-center overflow-hidden pt-14">
        <p className="mb-6 text-base text-ash-200">One life, kept in the register</p>

        <div className="book-stage relative">
          {/* the candle on the desk that the book is read by */}
          <div aria-hidden="true" className="absolute -left-20 bottom-4 z-20 hidden xl:block">
            <Candle lit className="h-40 w-20" />
          </div>

          <div className="book">
            {/* ribbon bookmarks, one per chapter */}
            <nav aria-label="Chapters" className="absolute -top-3 left-[54%] z-[60] flex gap-3">
              {CHAPTERS.map((c, k) => (
                <button
                  key={c.numeral}
                  onClick={() => jump(k)}
                  aria-label={`Chapter ${c.numeral}: ${c.title}`}
                  aria-current={k === i ? "step" : undefined}
                  className={cn("book-ribbon", k === i && "is-current", k < i && "is-read")}
                >
                  <span>{c.numeral}</span>
                </button>
              ))}
            </nav>

            {/* base pages under the stack: chapter I's text, and the last chapter's scene */}
            <Paper side="left" className={cn("book-base", i > 1 && "invisible")}>
              <TextPage i={0} start={textSeen >= 0} />
            </Paper>
            <Paper side="right" className={cn("book-base", i < N - 2 && "invisible")}>
              <div className="flex h-full flex-col justify-center">
                <SceneFor i={N - 1} start={sceneSeen >= N - 1} />
              </div>
            </Paper>

            {/* one leaf per page turn */}
            {Array.from({ length: N - 1 }, (_, k) => {
              const turned = k < i;
              const z = k === i ? 2 * N : turned ? k + 1 : N - k;
              return (
                <div
                  key={k}
                  ref={(el) => {
                    leafRefs.current[k] = el;
                  }}
                  className={cn("book-leaf", k === i && "is-turning", !near(k) && "invisible")}
                  style={{ zIndex: z, transform: k === i ? undefined : `rotateY(${turned ? -180 : 0}deg)` }}
                >
                  <div className="book-leaf-face">
                    <Paper side="right" className="h-full">
                      <div className="flex h-full flex-col justify-center">
                        <SceneFor i={k} start={sceneSeen >= k} />
                      </div>
                    </Paper>
                    <div className="book-leaf-shade book-leaf-shade-front" style={{ opacity: 0 }} />
                  </div>
                  <div className="book-leaf-face book-leaf-back">
                    <Paper side="left" className="h-full">
                      <TextPage i={k + 1} start={textSeen >= k + 1} />
                    </Paper>
                    <div className="book-leaf-shade book-leaf-shade-back" style={{ opacity: 0 }} />
                  </div>
                </div>
              );
            })}
            <div aria-hidden="true" className="book-spine" />
          </div>
        </div>

        <p className="mt-8 font-display text-lg italic text-ash-400" aria-live="polite">
          Folio {i + 1} of {N}. {last ? "The end of her register." : "Keep scrolling to turn the page."}
        </p>
      </div>
    </section>
  );
}

function MobilePage({ k }: { k: number }) {
  const [ref, seen] = useInView<HTMLElement>(0.2);
  return (
    <article ref={ref} className="book-paper book-paper-single space-y-10">
      <TextPage i={k} start={seen} />
      <SceneFor i={k} start={seen} />
    </article>
  );
}

function BookPages() {
  return (
    <section id="story" className="relative py-24">
      <div className="container">
        <p className="text-base text-ash-200">One life, kept in the register</p>
        <div className="mt-8 space-y-10">
          {CHAPTERS.map((c, k) => (
            <MobilePage key={c.numeral} k={k} />
          ))}
        </div>
      </div>
    </section>
  );
}
