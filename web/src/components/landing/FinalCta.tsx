"use client";

import { WrittenInView } from "@/components/motion/Written";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Candle } from "@/components/svg/Candle";
import { Embers } from "@/components/motion/Embers";
import { useInView } from "@/components/motion/hooks";
import { JackOLantern } from "@/components/spooky/JackOLantern";

/**
 * The page ends where Ana's story began: an unlit candle. It catches when it comes
 * into view, and its light is what the last call to action is read by.
 */
export function FinalCta() {
  const [ref, seen] = useInView<HTMLElement>(0.45);
  const [lit, setLit] = useState(false);

  useEffect(() => {
    if (!seen) return;
    const t = window.setTimeout(() => setLit(true), 450);
    return () => window.clearTimeout(t);
  }, [seen]);

  return (
    <section ref={ref} className="relative overflow-hidden py-28 sm:py-40">
      <div aria-hidden="true" className="final-bloom pointer-events-none absolute inset-0" data-lit={lit} />
      <div className="container relative text-center">
        <div className="relative mx-auto h-40 w-20">
          <JackOLantern className="absolute -left-36 bottom-0 h-20 w-24" />
          <JackOLantern mood="gape" className="absolute -right-32 bottom-1 h-14 w-16" />
          <Embers
            active={lit}
            origin={{ x: 0.5, y: 0.7 }}
            count={14}
            className="absolute -top-28 left-1/2 h-40 w-56 -translate-x-1/2"
          />
          <Candle lit={lit} className="relative h-40 w-20" />
        </div>
        <h2
          className={`mx-auto mt-10 max-w-4xl text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.98] transition-colors duration-[1600ms] ease-quiet ${
            lit ? "text-bone" : "text-ash-600"
          }`}
        >
          <WrittenInView text="Decide while you still can" pace={140} delay={500} />
        </h2>
        <p
          className={`mx-auto mt-6 max-w-xl text-lg transition-colors duration-[1600ms] ease-quiet ${
            lit ? "text-ash-200" : "text-ash-400"
          }`}
        >
          It takes about two minutes and an email address. We set up the wallet for you.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href="/consent/create" className="btn-primary h-12 px-6 text-base">
            Write your rules
          </Link>
          <Link href="/demo" className="btn-secondary h-12 px-6 text-base">
            Watch a séance
          </Link>
        </div>
      </div>
    </section>
  );
}
