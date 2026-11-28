"use client";

import { useState } from "react";
import { isOn } from "@config/features";
import { toRsl, fromRsl, RslError, type DnrRules, type ImportResult } from "@/lib/rsl";

const AUDIENCES = ["FAMILY_ONLY", "ANYONE", "DO_NOT_RESURRECT"] as const;
const PURPOSES = ["PRIVATE", "COMMERCIAL"] as const;

/** Spec 14: download this record's rules as an RSL 1.0 license. Hidden unless rslInterop is on. */
export function RslExport(props: {
  tokenId: bigint;
  scopes: readonly string[];
  audience: number;
  purpose: number;
  expiry: bigint;
  heirThreshold: bigint;
  heirCount: number;
  deathProof?: boolean;
}) {
  if (!isOn("rslInterop")) return null;

  const download = () => {
    const rules: DnrRules = {
      scopes: [...props.scopes],
      audience: AUDIENCES[props.audience],
      purpose: PURPOSES[props.purpose],
      expiry: Number(props.expiry),
      tokenId: props.tokenId.toString(),
      heirThreshold: Number(props.heirThreshold),
      heirCount: props.heirCount,
      deathProof: props.deathProof,
    };
    const xml = toRsl(rules, `${window.location.origin}/consent/${props.tokenId}`);
    const url = URL.createObjectURL(new Blob([xml], { type: "application/rsl+xml" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `dnr-consent-${props.tokenId}-rsl.xml` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-6 border-t border-bone/[0.08] pt-5">
      <button onClick={download} className="btn-secondary w-full">
        Export as RSL license
      </button>
      <p className="mt-2 text-xs text-ash-400">
        RSL 1.0, the licensing format AI crawlers read. DNR-only rules (heirs, death trigger) travel in a separate namespace.
      </p>
    </div>
  );
}

/** Spec 14: fill the create form from an RSL document. Hidden unless rslInterop is on. */
export function RslImport({ onImport }: { onImport: (result: ImportResult) => void }) {
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  if (!isOn("rslInterop")) return null;

  const read = async (file: File) => {
    setError("");
    setWarnings([]);
    try {
      const result = fromRsl(await file.text());
      setWarnings(result.warnings);
      onImport(result);
    } catch (e) {
      setError(e instanceof RslError ? e.message : "That file could not be read as RSL.");
    }
  };

  return (
    <div className="rounded-xl border border-dashed border-bone/15 p-5">
      <p className="text-sm text-bone">Already state your terms in RSL?</p>
      <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-ash-200 underline decoration-bone/30 underline-offset-4 hover:text-bone">
        Import an RSL license
        <input
          type="file"
          accept=".xml,application/xml,application/rsl+xml,text/xml"
          className="sr-only"
          onChange={(e) => e.target.files?.[0] && read(e.target.files[0])}
        />
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-bone">{error}</p>}
      {warnings.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-ash-400">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
