import Link from "next/link";
import { Mark } from "./Mark";
import { JackOLantern } from "@/components/spooky/JackOLantern";
import { BatRoost } from "@/components/spooky/BatRoost";

const CONSENT = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS;
const PASS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS;

export function SiteFooter() {
  return (
    <footer data-site-footer className="relative border-t border-bone/[0.08]">
      <BatRoost className="absolute right-[8%] top-0 hidden md:block" />
      <div className="container grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <Mark className="h-7 w-7" />
            <span className="font-display text-xl text-bone">Do Not Resurrect</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ash-400">
            An afterlife consent layer for AI. Built for Kiroween 2026, Frankenstein category, with Kiro.
          </p>
          <div className="mt-6 flex items-center gap-3">
            <JackOLantern className="h-10 w-12 shrink-0" />
            <p className="text-sm text-ash-400">The dead keep a few secrets here. Try saying boo.</p>
          </div>
        </div>
        <div>
          <p className="eyebrow">Walk the grounds</p>
          <ul className="mt-3 space-y-2 text-sm text-ash-200">
            <li><Link className="hover:text-bone" href="/consent/create">Write your rules</Link></li>
            <li><Link className="hover:text-bone" href="/demo">Watch a séance</Link></li>
            <li><Link className="hover:text-bone" href="/audit">Book of the Dead</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow">On-chain, Ethereum Sepolia</p>
          <ul className="mt-3 space-y-2 font-mono text-xs text-ash-400">
            {CONSENT && (
              <li>
                <a className="hover:text-bone" href={`https://sepolia.etherscan.io/address/${CONSENT}#code`} target="_blank" rel="noreferrer">
                  ConsentToken {CONSENT.slice(0, 6)}…{CONSENT.slice(-4)}
                </a>
              </li>
            )}
            {PASS && (
              <li>
                <a className="hover:text-bone" href={`https://sepolia.etherscan.io/address/${PASS}#code`} target="_blank" rel="noreferrer">
                  SummoningPass {PASS.slice(0, 6)}…{PASS.slice(-4)}
                </a>
              </li>
            )}
            <li className="font-sans text-ash-400">Source verified on Etherscan</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
