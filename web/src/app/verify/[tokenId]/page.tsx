"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { bundleHash, verifyBundle, type ConsentBundle, type Verdict } from "@/lib/pq";
import { findAnchor, originalOwner, readOnchainDocument, type Anchor } from "@/lib/pqChain";
import { Check } from "@/components/svg/Check";
import { X } from "@/components/svg/X";

type Result =
  | { kind: "loading" }
  | { kind: "missing"; why: string }
  | { kind: "done"; anchor: Anchor; bundle: ConsentBundle; verdict: Verdict };

/** Spec 15: anyone can check a record's post-quantum consent signature, in the browser */
export default function VerifyPage() {
  const params = useParams();
  if (!/^\d+$/.test(String(params.tokenId))) notFound();
  const tokenId = BigInt(params.tokenId as string);
  const [result, setResult] = useState<Result>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const owner = await originalOwner(tokenId);
      if (!owner) return { kind: "missing", why: "No consent record with this number exists." } as const;
      const anchor = await findAnchor(tokenId, owner);
      if (!anchor) return { kind: "missing", why: "The owner has not signed this record with a post-quantum key." } as const;
      const res = await fetch(`/api/pq?hash=${anchor.hash}&tokenId=${tokenId}`);
      if (!res.ok) return { kind: "missing", why: "The signed document could not be found." } as const;
      const { bundle } = (await res.json()) as { bundle: ConsentBundle };
      const onchain = await readOnchainDocument(tokenId);
      const verdict = verifyBundle(bundle, { expectedHash: anchor.hash, onchain: onchain ?? undefined });
      return { kind: "done", anchor, bundle, verdict } as const;
    })()
      .then((r) => !cancelled && setResult(r))
      .catch(() => !cancelled && setResult({ kind: "missing", why: "The chain could not be read. Try again in a moment." }));
    return () => {
      cancelled = true;
    };
  }, [tokenId]);

  const rows =
    result.kind === "done"
      ? ([
          ["Signed with ML-DSA-65 (FIPS 204)", result.verdict.signatureValid],
          ["Anchored on chain by the person who wrote these rules", result.verdict.hashMatches === true],
          ["Matches the rules on chain today", result.verdict.matchesChain === true],
        ] as const)
      : [];
  const allGood = result.kind === "done" && result.verdict.reasons.length === 0;

  return (
    <main className="container max-w-2xl pb-28 pt-14">
      <p className="eyebrow">Consent record #{tokenId.toString()}</p>
      <h1 className="mt-3 text-display-lg text-bone">
        {result.kind === "loading" ? "Checking…" : allGood ? <>Signature <span className="text-ember">holds</span></> : result.kind === "done" ? "Signature does not hold" : "Nothing to check"}
      </h1>

      {result.kind === "missing" && <p className="mt-5 text-lg text-ash-200" role="status">{result.why}</p>}

      {result.kind === "done" && (
        <>
          <ul className="mt-8 space-y-3" role="status">
            {rows.map(([label, ok]) => (
              <li key={label} className="flex items-center gap-3 text-ash-200">
                {ok ? <Check className="h-5 w-5 text-bone" /> : <X className="h-5 w-5 text-bone" />}
                <span className={ok ? "text-bone" : "text-ash-200"}>{label}</span>
              </li>
            ))}
          </ul>
          {result.verdict.reasons.length > 0 && (
            <ul className="mt-6 list-disc space-y-1 pl-5 text-sm text-ash-200">
              {result.verdict.reasons.map((r) => <li key={r}>{r}</li>)}
            </ul>
          )}
          <dl className="mt-10 space-y-2 break-all font-mono text-xs text-ash-400">
            <div>Signed by {result.anchor.attester} on {new Date(result.anchor.time * 1000).toLocaleString()}</div>
            <div>Document hash {bundleHash(result.bundle)}</div>
            <div>EAS attestation {result.anchor.uid}</div>
          </dl>
          <p className="mt-8 text-sm text-ash-400">
            This protects the record of consent against a future quantum forger. Sealed memories are still protected by classical
            cryptography.
          </p>
        </>
      )}

      <p className="mt-10 text-sm">
        <Link href={`/consent/${tokenId}`} className="text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
          View the record
        </Link>
      </p>
    </main>
  );
}
