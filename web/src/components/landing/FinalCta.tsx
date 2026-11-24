import Link from "next/link";
import { Reveal } from "@/components/site/Reveal";
import { Candle } from "@/components/svg/Candle";

export function FinalCta() {
  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      <div className="container relative text-center">
        <Reveal className="flex justify-center">
          <Candle lit className="h-28 w-14" />
        </Reveal>
        <Reveal delay={50}>
          <h2 className="mx-auto mt-8 max-w-3xl text-display-xl text-bone">
            Decide <span className="text-ember">while you still can</span>
          </h2>
        </Reveal>
        <Reveal delay={100}>
          <p className="mx-auto mt-6 max-w-xl text-lg text-ash-200">
            It takes about two minutes and an email address. We set up the wallet for you.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/consent/create" className="btn-primary h-12 px-6 text-base">
              Write your rules
            </Link>
            <Link href="/demo" className="btn-secondary h-12 px-6 text-base">
              Watch a séance
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
