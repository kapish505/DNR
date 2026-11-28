"use client";

import { useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isOn } from "@config/features";
import { Check } from "@/components/svg/Check";
import { X } from "@/components/svg/X";

/** Spec 13: anyone can check whether a recording is a DNR summoning, and under which pass */

interface Result {
  verified: boolean
  state: "Trusted" | "Valid" | "Invalid" | "none"
  problems: string[]
  aiGenerated: boolean
  summoning: { passId: string; consentTokenId: string; consentToken: string } | null
  issuer: string | null
  signedAt: string | null
  manifestHash: string | null
  recordedOnChain: boolean
  onchainPassId: string | null
  passMatches: boolean
  passValidNow: boolean | null
}

export default function VerifyRecordingPage() {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");

  if (!isOn("provenance")) notFound();

  const check = async (file: File) => {
    setBusy(true);
    setError("");
    setResult(null);
    setName(file.name);
    try {
      const res = await fetch("/api/provenance/verify", { method: "POST", body: file });
      const out = await res.json();
      if (!res.ok) throw new Error(out.message || "The recording could not be checked.");
      setResult(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The recording could not be checked.");
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<[string, boolean]> = result
    ? [
        ["Content Credentials intact and signed by Do Not Resurrect", result.state === "Trusted"],
        ["Declared AI-generated", result.aiGenerated],
        ["Names a summoning pass and a consent record", !!result.summoning],
        ["Recorded on chain under that same pass", result.passMatches],
      ]
    : [];

  return (
    <main className="container max-w-2xl pb-28 pt-14">
      <p className="eyebrow">Verify a recording</p>
      <h1 className="mt-3 text-display-lg text-bone">
        {busy ? "Checking…" : !result ? "Is this voice a summoning?" : result.verified ? <>It is a <span className="text-ember">summoning</span></> : "Not a verified summoning"}
      </h1>
      <p className="mt-5 text-lg text-ash-200">
        Every voice reply from a séance carries Content Credentials (C2PA) saying it is AI-generated and naming the pass it was made
        under, and its fingerprint is written on chain at that moment. Drop a recording here to check. It is not stored.
      </p>

      <label className="mt-8 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-bone/20 bg-ash-900 px-6 py-10 text-center hover:border-bone/40">
        <span className="text-bone">{name || "Choose a .wav recording"}</span>
        <span className="mt-1 text-sm text-ash-400">From a séance's download button</span>
        <input type="file" accept="audio/wav,audio/x-wav,.wav" className="sr-only" onChange={(e) => e.target.files?.[0] && check(e.target.files[0])} disabled={busy} />
      </label>

      {error && <p role="alert" className="mt-5 text-bone">{error}</p>}

      {result && (
        <>
          {result.state === "none" ? (
            <p className="mt-8 text-ash-200" role="status">This file carries no Content Credentials, so nothing says where it came from.</p>
          ) : (
            <ul className="mt-8 space-y-3" role="status">
              {rows.map(([label, ok]) => (
                <li key={label} className="flex items-center gap-3 text-ash-200">
                  {ok ? <Check className="h-5 w-5 text-bone" /> : <X className="h-5 w-5 text-bone" />}
                  <span className={ok ? "text-bone" : "text-ash-200"}>{label}</span>
                </li>
              ))}
            </ul>
          )}
          {result.state === "Invalid" && <p className="mt-4 text-sm text-ash-200">The audio was changed after it was signed.</p>}
          {result.state === "Valid" && <p className="mt-4 text-sm text-ash-200">Intact, but signed by someone other than Do Not Resurrect.</p>}
          {result.summoning && (
            <dl className="mt-10 space-y-2 break-all font-mono text-xs text-ash-400">
              <div>Pass #{result.summoning.passId} · consent record #{result.summoning.consentTokenId}</div>
              {result.signedAt && <div>Signed {new Date(result.signedAt).toLocaleString()} by {result.issuer}</div>}
              {result.manifestHash && <div>Manifest hash {result.manifestHash}</div>}
              {result.passValidNow !== null && <div>The pass is {result.passValidNow ? "still valid" : "no longer valid (revoked or expired)"} today</div>}
            </dl>
          )}
          {result.summoning && (
            <p className="mt-8 text-sm">
              <Link href={`/consent/${result.summoning.consentTokenId}`} className="text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
                View the consent record
              </Link>
            </p>
          )}
        </>
      )}

      <p className="mt-10 text-xs text-ash-400">
        Signed under the Do Not Resurrect root certificate (<a href="/provenance/dnr-root.pem" className="underline">dnr-root.pem</a>), a
        testnet certificate. Other C2PA tools will show the signer as untrusted unless you add this root.
      </p>
    </main>
  );
}
