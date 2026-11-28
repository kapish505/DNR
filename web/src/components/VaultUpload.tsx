"use client";

import { useState } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { sealMemories } from "@/lib/vault/client";
import { Check } from "@/components/svg/Check";
import { friendlyError } from "@/lib/errors";
import { useSetVaultIndex } from "@/hooks/useVaultIndex";

interface VaultUploadProps {
  tokenId: bigint;
  scopes: readonly string[];
}

type Status =
  | { kind: "idle" }
  | { kind: "sealing" }
  | { kind: "sealed"; size: number; sha256: string }
  | { kind: "error"; message: string };

/**
 * Owner-only, ALIVE-only: seal memories into this token's vault.
 * One memory per line. Encrypted in this browser with AES-256-GCM. The key goes to
 * Lighthouse Kavach under the rule hasValidPass(reader, token, scope), with no owner,
 * so it is released later only to a grantee whose pass is valid at that moment.
 */
export function VaultUpload({ tokenId, scopes }: VaultUploadProps) {
  const { signMessageAsync } = useSignMessage();
  const { address } = useAccount();
  const textScopes = scopes.filter((s) => s === "text");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Spec 12: point the chain at the new vault index on IPFS
  const index = useSetVaultIndex();

  if (textScopes.length === 0) return null;

  const seal = async () => {
    if (!address || text.trim().length === 0) return;
    setStatus({ kind: "sealing" });
    try {
      const data = await sealMemories({
        summoningPass: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS!,
        tokenId: tokenId.toString(),
        scope: "text",
        text: text.trim(),
        ownerAddress: address,
        signMessage: (message) => signMessageAsync({ message }),
      });
      setStatus({ kind: "sealed", size: data.size, sha256: data.sha256 });
      index.setVaultIndex(tokenId, data.indexCid);
      setText("");
    } catch (error) {
      setStatus({ kind: "error", message: friendlyError(error, "The memories could not be sealed. Try again.") });
    }
  };

  return (
    <div className="card mb-8">
      <h2 className="mb-2 text-3xl text-bone">Seal memories</h2>
      <p className="text-sm text-graveyard-muted mb-4">
        One memory per line. They are encrypted in your browser before anything is uploaded. The
        key is released only to someone holding a valid summoning pass with the text scope, checked
        on-chain at that moment. Sealing again replaces what is stored.
      </p>
      <label htmlFor="vault-memories" className="label">
        Memories (text scope)
      </label>
      <textarea
        id="vault-memories"
        className="input min-h-[140px] mb-4"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Summers by the lake with my sister.\nAlways said: be kind, even when it is hard."}
        disabled={status.kind === "sealing"}
      />
      <button
        onClick={seal}
        disabled={status.kind === "sealing" || text.trim().length === 0}
        className="btn-primary w-full"
      >
        {status.kind === "sealing" ? "Sealing…" : "Seal in vault"}
      </button>

      <div aria-live="polite" className="mt-4 text-sm">
        {status.kind === "sealed" && (
          <p className="inline-flex items-center gap-2 text-graveyard-accent">
            <span aria-hidden="true">
              <Check className="w-4 h-4" />
            </span>
            Sealed {status.size} bytes (sha256 {status.sha256.slice(0, 12)}…)
            {(index.isPending || index.isConfirming) && " · recording its IPFS location on chain…"}
            {index.isSuccess && " · its IPFS location is on chain"}
          </p>
        )}
        {index.error && <p role="alert" className="text-bone">{friendlyError(index.error, "The vault's location could not be recorded on chain. Seal again to retry.")}</p>}
        {status.kind === "error" && (
          <p role="alert" className="text-bone">
            {status.message}
          </p>
        )}
      </div>
    </div>
  );
}
