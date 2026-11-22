"use client";

import { useState, useEffect, type ReactNode } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { Address, isAddress } from "viem";
import { SignInGate } from "@/components/SignInGate";
import { useMintConsentToken } from "@/hooks/useConsentToken";
import { Headstone } from "@/components/svg/Headstone";
import { Reveal } from "@/components/site/Reveal";
import { cn } from "@/lib/utils";

type Scope = "text" | "voice" | "likeness";
type Audience = 0 | 1 | 2; // FAMILY_ONLY | ANYONE | DO_NOT_RESURRECT

const SCOPES: { key: Scope; title: string; detail: string }[] = [
  { key: "text", title: "Words", detail: "Messages, letters and notes, so a model can write like you." },
  { key: "voice", title: "Voice", detail: "Recordings, so a stock voice can read your words aloud." },
  { key: "likeness", title: "Likeness", detail: "Photos and video of your face." },
];

const AUDIENCES: { key: Audience; title: string; detail: string }[] = [
  { key: 0, title: "Family only", detail: "Only the heirs you name may ever be granted a pass." },
  { key: 1, title: "Anyone", detail: "Your heirs may grant a pass to anyone they choose." },
  { key: 2, title: "Do not resurrect", detail: "Nobody, ever. No pass can be minted, not even by your heirs." },
];

const EXPIRY = [
  { days: 365, label: "1 year" },
  { days: 3650, label: "10 years" },
  { days: 365 * 30, label: "30 years" },
];

function Section({ numeral, title, hint, children }: { numeral: string; title: string; hint: string; children: ReactNode }) {
  return (
    <Reveal as="section" className="border-t border-bone/[0.08] pt-10">
      <div className="flex items-baseline gap-4">
        <span className="font-mono text-sm text-ash-400">{numeral}</span>
        <div>
          <h2 className="text-3xl text-bone sm:text-4xl">{title}</h2>
          <p className="mt-1 text-sm text-ash-400">{hint}</p>
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </Reveal>
  );
}

function Tile({
  selected,
  onClick,
  title,
  detail,
  grave = false,
  role = "checkbox",
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  detail: string;
  grave?: boolean;
  role?: "checkbox" | "radio";
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "group relative w-full rounded-xl border p-5 text-left transition-colors duration-150",
        selected
          ? grave
            ? "border-bone/50 bg-bone/[0.06]"
            : "border-amber/60 bg-amber/[0.07]"
          : "border-bone/[0.08] bg-ash-900 hover:border-bone/20"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute right-4 top-4 h-3 w-3 rounded-full border transition-colors duration-150",
          selected ? (grave ? "border-bone bg-bone" : "border-amber bg-amber") : "border-ash-600"
        )}
      />
      <span className={cn("block font-display text-2xl", selected ? "text-bone" : "text-ash-200")}>
        {title}
      </span>
      <span className="mt-1.5 block pr-6 text-sm leading-relaxed text-ash-400">{detail}</span>
    </button>
  );
}

export default function CreateConsentPage() {
  const { authenticated } = usePrivy();
  const { address } = useAccount();
  const router = useRouter();
  const { mint, isPending, isConfirming, isSuccess, hash, tokenId, error: contractError } = useMintConsentToken();

  const [error, setError] = useState("");
  const [scopes, setScopes] = useState<Record<Scope, boolean>>({ text: true, voice: false, likeness: false });
  const [audience, setAudience] = useState<Audience>(0);
  const [purpose, setPurpose] = useState<0 | 1>(0);
  const [expiryDays, setExpiryDays] = useState(3650);
  const [heirs, setHeirs] = useState<string[]>(["", ""]);
  const [threshold, setThreshold] = useState(2);
  const heartbeatInterval = 60; // demo mode

  const filledHeirs = heirs.map((h) => h.trim()).filter(Boolean);

  // Go to the new token once its ID is known from the receipt
  useEffect(() => {
    if (isSuccess && tokenId !== undefined) {
      const t = window.setTimeout(() => router.push(`/consent/${tokenId.toString()}`), 1600);
      return () => window.clearTimeout(t);
    }
  }, [isSuccess, tokenId, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const selected = (Object.keys(scopes) as Scope[]).filter((s) => scopes[s]);
      if (selected.length === 0) throw new Error("Choose at least one thing your rules cover.");
      if (filledHeirs.length === 0) throw new Error("Name at least one heir.");
      if (filledHeirs.some((h) => !isAddress(h))) throw new Error("Each heir must be a wallet address (0x…).");
      if (new Set(filledHeirs.map((h) => h.toLowerCase())).size !== filledHeirs.length)
        throw new Error("Each heir can only be named once.");
      if (address && filledHeirs.some((h) => h.toLowerCase() === address.toLowerCase()))
        throw new Error("You cannot be your own heir.");
      if (threshold < 1 || threshold > filledHeirs.length)
        throw new Error(`Choose between 1 and ${filledHeirs.length} heirs to confirm.`);

      await mint({
        scopes: selected,
        audience,
        purpose,
        expiry: BigInt(Math.floor(Date.now() / 1000) + expiryDays * 86400),
        heirs: filledHeirs as Address[],
        heirThreshold: threshold,
        heartbeatInterval,
      });
    } catch (err: any) {
      setError(err.message || "Your rules could not be sealed.");
    }
  };

  if (!authenticated) {
    return <SignInGate reason="Sign in to write your rules. We create an embedded wallet for you, so there is no extension to install and no popup to approve." />;
  }

  const epitaph =
    audience === 2
      ? ["DO NOT", "RESURRECT", "", "No pass may ever", "be granted"]
      : [
          "Here rest the wishes",
          `Words: ${scopes.text ? "yes" : "no"}`,
          `Voice: ${scopes.voice ? (audience === 0 ? "family" : "yes") : "no"}`,
          `Likeness: ${scopes.likeness ? "yes" : "never"}`,
          purpose === 0 ? "Private only" : "Commercial allowed",
          `Heirs: ${Math.min(threshold, Math.max(filledHeirs.length, 1))} of ${Math.max(filledHeirs.length, 1)}`,
        ];

  const busy = isPending || isConfirming;

  return (
    <main className="container pb-28 pt-14">
      <div className="grid gap-14 lg:grid-cols-[1fr_380px]">
        <form onSubmit={handleSubmit} className="space-y-12">
          <header>
            <p className="eyebrow">Your consent token</p>
            <h1 className="mt-3 text-display-lg text-bone">
              Write your rules <span className="text-ember">while you can</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ash-200">
              Five choices, sealed to your wallet. Only you can change them, and only while you keep a
              heartbeat.
            </p>
          </header>

          <Section numeral="I" title="What may be recreated" hint="Choose any. Unchosen means never.">
            <div className="grid gap-3 sm:grid-cols-3">
              {SCOPES.map((s) => (
                <Tile
                  key={s.key}
                  selected={scopes[s.key]}
                  onClick={() => setScopes((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                  title={s.title}
                  detail={s.detail}
                />
              ))}
            </div>
          </Section>

          <Section numeral="II" title="Who may summon you" hint="Decides who your heirs may ever grant a pass to.">
            <div role="radiogroup" aria-label="Audience" className="grid gap-3 sm:grid-cols-3">
              {AUDIENCES.map((a) => (
                <Tile
                  key={a.key}
                  role="radio"
                  selected={audience === a.key}
                  onClick={() => setAudience(a.key)}
                  title={a.title}
                  detail={a.detail}
                  grave={a.key === 2}
                />
              ))}
            </div>
          </Section>

          <Section numeral="III" title="For what" hint="Applies to every pass your heirs grant.">
            <div role="radiogroup" aria-label="Purpose" className="grid gap-3 sm:grid-cols-2">
              <Tile role="radio" selected={purpose === 0} onClick={() => setPurpose(0)} title="Private" detail="Remembrance only, never in products, ads or paid services." />
              <Tile role="radio" selected={purpose === 1} onClick={() => setPurpose(1)} title="Commercial" detail="May also be used in paid products, within your other rules." />
            </div>
          </Section>

          <Section numeral="IV" title="Your heirs" hint="The people who confirm your death and hold the keys after it.">
            <div className="space-y-3">
              {heirs.map((h, i) => (
                <div key={i} className="flex gap-2">
                  <label className="sr-only" htmlFor={`heir-${i}`}>Heir {i + 1} wallet address</label>
                  <input
                    id={`heir-${i}`}
                    value={h}
                    onChange={(e) => setHeirs((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                    placeholder={`Heir ${i + 1}: 0x…`}
                    spellCheck={false}
                    className={cn("input font-mono text-sm", h && !isAddress(h.trim()) && "border-bone/50")}
                  />
                  {heirs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setHeirs((prev) => prev.filter((_, j) => j !== i))}
                      className="btn-secondary px-4"
                      aria-label={`Remove heir ${i + 1}`}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              {heirs.length < 10 && (
                <button type="button" onClick={() => setHeirs((p) => [...p, ""])} className="text-sm text-bone underline decoration-bone/30 underline-offset-4 transition-colors duration-150 hover:decoration-bone">
                  Add another heir
                </button>
              )}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <span className="text-ash-200">Confirmations needed</span>
              <div className="flex items-center rounded-lg border border-bone/10 bg-ash-800">
                <button type="button" onClick={() => setThreshold((t) => Math.max(1, t - 1))} className="px-4 py-2 text-ash-200 hover:text-bone" aria-label="Fewer">−</button>
                <span className="min-w-[5ch] text-center font-display text-2xl text-bone" aria-live="polite">
                  {threshold} of {Math.max(filledHeirs.length, heirs.length)}
                </span>
                <button type="button" onClick={() => setThreshold((t) => Math.min(heirs.length, t + 1))} className="px-4 py-2 text-ash-200 hover:text-bone" aria-label="More">+</button>
              </div>
            </div>
          </Section>

          <Section numeral="V" title="Heartbeat and expiry" hint="Proof of life, and the day these rules lapse.">
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-xl border border-bone/[0.08] bg-ash-900 p-5">
                <p className="label">Heartbeat</p>
                <p className="font-display text-3xl text-bone">Every 60 seconds</p>
                <p className="mt-1 text-sm text-ash-400">Demo mode, so the whole story fits in a few minutes.</p>
              </div>
              <div className="rounded-xl border border-bone/[0.08] bg-ash-900 p-5">
                <p className="label">Rules expire after</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {EXPIRY.map((x) => (
                    <button
                      key={x.days}
                      type="button"
                      onClick={() => setExpiryDays(x.days)}
                      aria-pressed={expiryDays === x.days}
                      className={cn(
                        "h-9 rounded-md border px-3 text-sm transition-colors duration-150",
                        expiryDays === x.days ? "border-bone/50 bg-bone/10 text-bone" : "border-bone/10 bg-ash-800 text-ash-200 hover:border-bone/20"
                      )}
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Section>

          <div className="space-y-4 border-t border-bone/[0.08] pt-10">
            {(error || contractError) && (
              <p role="alert" className="rounded-lg border border-bone/20 bg-bone/5 px-4 py-3 text-sm text-bone">
                {error || contractError?.message?.split("\n")[0]}
              </p>
            )}
            {isSuccess && (
              <p role="status" className="rounded-lg border border-amber/30 bg-amber/10 px-4 py-3 text-sm text-amber">
                Sealed. Taking you to your stone{tokenId !== undefined ? ` (#${tokenId.toString()})` : ""}…
              </p>
            )}
            <button type="submit" disabled={busy || isSuccess} className="btn-primary h-12 w-full text-base">
              {isPending ? "Signing…" : isConfirming ? "Sealing on-chain…" : isSuccess ? "Sealed" : "Seal my rules"}
            </button>
            {hash && (
              <p className="text-center font-mono text-xs text-ash-400">
                Transaction {hash.slice(0, 10)}…{hash.slice(-8)}
              </p>
            )}
          </div>
        </form>

        {/* The rules, engraved as you choose them */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-bone/[0.08] bg-ash-900 p-6">
            <p className="eyebrow text-center">Your stone, as it would read</p>
            <div className="mt-4 flex justify-center">
              <Headstone epitaph={epitaph} className="h-[360px] w-[264px]" />
            </div>
            <p className="mt-4 text-center text-xs leading-relaxed text-ash-400">
              Nothing is engraved until your heirs confirm your death. Until then, these rules are yours to change.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
