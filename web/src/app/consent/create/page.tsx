"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";
import { Address, isAddress } from "viem";
import { SignInGate } from "@/components/SignInGate";
import { useMintConsentToken } from "@/hooks/useConsentToken";
import { Headstone } from "@/components/svg/Headstone";
import { Candle } from "@/components/svg/Candle";
import { JackOLantern } from "@/components/spooky/JackOLantern";
import { Spider } from "@/components/spooky/Spider";
import { Reveal } from "@/components/site/Reveal";
import { cn } from "@/lib/utils";
import { friendlyError } from "@/lib/errors";
import { isOn } from "@config/features";
import { RslImport } from "@/components/flags/RslTools";
import { useSignMessage } from "wagmi";
import { SALT_MESSAGE, commitRules, saltFrom, type PrivateRules } from "@/lib/privateRules";
import { sealRules } from "@/lib/privateRulesVault";
import { useSetVaultIndex } from "@/hooks/useVaultIndex";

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
        "choice group relative flex w-full items-start gap-4 rounded-lg py-4 pl-2 pr-3 text-left",
        selected && "is-chosen",
        grave && "is-grave"
      )}
    >
      {/* each choice is a candle: lit when chosen */}
      <span aria-hidden="true" className="relative mt-1 shrink-0">
        <Candle lit={selected} className="h-14 w-7" />
      </span>
      <span className="min-w-0">
        <span className={cn("choice-title block font-display text-[1.75rem] leading-tight", selected ? "text-bone" : "text-ash-200")}>
          {title}
        </span>
        <span className="mt-1.5 block text-sm leading-relaxed text-ash-400">{detail}</span>
      </span>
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
  // Spec 8 (deathProof flag): a registrar must also attest, then a challenge window must pass
  const [registrar, setRegistrar] = useState("");
  const [challengeWindow, setChallengeWindow] = useState(120);
  // Spec 11 (privateRules flag): only a commitment goes on chain; the rules are sealed for the heirs
  const [keepPrivate, setKeepPrivate] = useState(isOn("privateRules"));
  const { signMessageAsync } = useSignMessage();
  const pendingRules = useRef<{ rules: PrivateRules; salt: bigint } | null>(null);
  const [sealState, setSealState] = useState<"idle" | "sealing" | "done" | "failed">("idle");
  const [sealError, setSealError] = useState("");
  const vaultIndex = useSetVaultIndex();

  const filledHeirs = heirs.map((h) => h.trim()).filter(Boolean);

  // Private rules: once minted, seal the rules and salt so the heirs can prove requests later
  useEffect(() => {
    if (!isSuccess || tokenId === undefined || !pendingRules.current || !address || sealState !== "idle") return;
    const { rules, salt } = pendingRules.current;
    setSealState("sealing");
    sealRules({ tokenId, rules, salt, owner: address, signMessage: (message) => signMessageAsync({ message }) })
      .then((out) => {
        // Spec 12: the sealed rules are pinned on IPFS; point the chain at the token's new index
        vaultIndex.setVaultIndex(tokenId, out.indexCid);
        setSealState("done");
      })
      .catch((e) => {
        setSealError(friendlyError(e, "Your rules are on chain, but they could not be sealed for your heirs yet."));
        setSealState("failed");
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuccess, tokenId, address, sealState, signMessageAsync]);

  // Go to the new token once its ID is known from the receipt (and private rules are sealed)
  const sealSettled = !pendingRules.current || (sealState === "done" && !vaultIndex.isPending && !vaultIndex.isConfirming);
  useEffect(() => {
    if (isSuccess && tokenId !== undefined && sealSettled) {
      const t = window.setTimeout(() => router.push(`/consent/${tokenId.toString()}`), 1600);
      return () => window.clearTimeout(t);
    }
  }, [isSuccess, tokenId, router, sealSettled]);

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

      if (isOn("deathProof")) {
        if (!isAddress(registrar.trim())) throw new Error("Name a registrar: the wallet that will confirm your death (0x…).");
        if (address && registrar.trim().toLowerCase() === address.toLowerCase()) throw new Error("You cannot be your own registrar.");
      }

      const expiry = BigInt(Math.floor(Date.now() / 1000) + expiryDays * 86400);
      let privateCommitment: `0x${string}` | undefined;
      if (isOn("privateRules") && keepPrivate) {
        const salt = saltFrom(await signMessageAsync({ message: SALT_MESSAGE }), expiry);
        const rules: PrivateRules = { scopes: selected, audience, purpose };
        pendingRules.current = { rules, salt };
        privateCommitment = commitRules(rules, salt);
      } else {
        pendingRules.current = null;
      }

      await mint({
        scopes: selected,
        audience,
        purpose,
        privateCommitment,
        expiry,
        heirs: filledHeirs as Address[],
        heirThreshold: threshold,
        heartbeatInterval,
        deathProof: isOn("deathProof") ? { registrars: [registrar.trim() as Address], challengeWindow } : undefined,
      });
    } catch (err: any) {
      setError(friendlyError(err, "Your rules could not be sealed. Try again."));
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
      <div className="grid grid-cols-1 gap-14 lg:grid-cols-[1fr_460px]">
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

          <RslImport
            onImport={({ rules }) => {
              setScopes({ text: rules.scopes.includes("text"), voice: rules.scopes.includes("voice"), likeness: rules.scopes.includes("likeness") });
              setAudience(({ FAMILY_ONLY: 0, ANYONE: 1, DO_NOT_RESURRECT: 2 } as const)[rules.audience]);
              setPurpose(rules.purpose === "COMMERCIAL" ? 1 : 0);
              if (rules.expiry) setExpiryDays(Math.max(1, Math.round((rules.expiry * 1000 - Date.now()) / 86_400_000)));
            }}
          />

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

          {isOn("deathProof") && (
            <Section numeral="VI" title="Proof of death" hint="Your heirs' word alone will not do. Someone independent must confirm it too.">
              <div className="space-y-4">
                <div>
                  <label className="label" htmlFor="registrar">Registrar</label>
                  <input
                    id="registrar"
                    value={registrar}
                    onChange={(e) => setRegistrar(e.target.value)}
                    placeholder="0x… a notary, a registry, a person you trust"
                    spellCheck={false}
                    className={cn("input font-mono text-sm", registrar && !isAddress(registrar.trim()) && "border-bone/50")}
                  />
                  <p className="mt-2 text-sm text-ash-400">
                    They attest your death on the Ethereum Attestation Service. Until they do, your heirs cannot declare it.
                  </p>
                </div>
                <div>
                  <p className="label">Time to object</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[
                      { s: 120, label: "2 minutes (demo)" },
                      { s: 7 * 86_400, label: "7 days" },
                    ].map((w) => (
                      <button
                        key={w.s}
                        type="button"
                        onClick={() => setChallengeWindow(w.s)}
                        aria-pressed={challengeWindow === w.s}
                        className={cn(
                          "h-9 rounded-md border px-3 text-sm transition-colors duration-150",
                          challengeWindow === w.s ? "border-bone/50 bg-bone/10 text-bone" : "border-bone/10 bg-ash-800 text-ash-200 hover:border-bone/20"
                        )}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-ash-400">
                    After the heirs and the registrar agree, you still have this long. One heartbeat from you cancels everything.
                  </p>
                </div>
              </div>
            </Section>
          )}

          {isOn("privateRules") && (
            <Section numeral={isOn("deathProof") ? "VII" : "VI"} title="Private rules" hint="Choose whether the world can read what you allowed.">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={keepPrivate}
                  onChange={(e) => setKeepPrivate(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span>
                  <span className="text-bone">Keep my rules off the public chain</span>
                  <span className="mt-1 block text-sm text-ash-400">
                    Only a fingerprint of your rules is stored on chain. You and your heirs can read them. Anyone who asks for a pass must
                    prove, in zero knowledge, that the request fits them. A pass, once granted, is public and shows what it allows.
                  </span>
                </span>
              </label>
            </Section>
          )}

          <div className="space-y-4 border-t border-bone/[0.08] pt-10">
            {(error || contractError) && (
              <p role="alert" className="rounded-lg border border-bone/20 bg-bone/5 px-4 py-3 text-sm text-bone">
                {error || friendlyError(contractError, "Your rules could not be sealed. Try again.")}
              </p>
            )}
            {isSuccess && sealState === "sealing" && (
              <p role="status" className="rounded-lg border border-bone/20 bg-bone/5 px-4 py-3 text-sm text-ash-200">
                On chain. Sealing your rules so only you and your heirs can read them…
              </p>
            )}
            {isSuccess && sealState === "failed" && (
              <div role="alert" className="rounded-lg border border-bone/20 bg-bone/5 px-4 py-3 text-sm text-bone">
                <p>{sealError}</p>
                <p className="mt-2 text-ash-400">You can seal them again from your stone&apos;s page.</p>
                <div className="mt-3 flex gap-3">
                  <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={() => setSealState("idle")}>Try again</button>
                  {tokenId !== undefined && (
                    <button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={() => router.push(`/consent/${tokenId.toString()}`)}>Go to my stone</button>
                  )}
                </div>
              </div>
            )}
            {isSuccess && sealSettled && (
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
          {/* no box: the stone stands in its own patch of the churchyard */}
          <div className="grave-plot relative pt-2">
            <Spider className="left-[18%]" drop={120} after={6000} />
            <p className="text-center font-display text-lg italic text-ash-200">Your stone, as it would read</p>
            <div className="relative mt-2 flex justify-center">
              <Headstone epitaph={epitaph} className="relative z-10 h-[440px] w-[336px] sm:h-[520px] sm:w-[398px]" />
              <JackOLantern className="absolute bottom-3 left-0 z-20 h-16 w-20" />
              <JackOLantern mood="gape" className="absolute bottom-5 right-2 z-20 h-11 w-14" />
            </div>
            <p className="mx-auto mt-2 max-w-xs text-center text-sm leading-relaxed text-ash-400">
              Nothing is engraved until your heirs confirm your death. Until then, these rules are yours to change.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
