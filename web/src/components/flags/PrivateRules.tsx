"use client";

import { useCallback, useState } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { zeroHash, type Hex } from "viem";
import { isOn } from "@config/features";
import { useRulesCommitment } from "@/hooks/useConsentToken";
import { SALT_MESSAGE, recoverRules, saltFrom, type PrivateRules } from "@/lib/privateRules";
import { openRules, sealRules } from "@/lib/privateRulesVault";
import { friendlyError } from "@/lib/errors";
import { useSetVaultIndex } from "@/hooks/useVaultIndex";

/** Spec 11: the token's private-rules commitment, or null when its rules are public (or the flag is off) */
export function usePrivateCommitment(tokenId: bigint): Hex | null {
  const { data } = useRulesCommitment(tokenId);
  if (!isOn("privateRules") || !data || data === zeroHash) return null;
  return data as Hex;
}

export type Opened = { rules: PrivateRules; salt: bigint };

/**
 * Open the private rules. The owner re-derives the salt from their wallet and finds the rules from
 * the commitment alone; an heir opens the sealed copy, which Kavach releases only to canReadRules.
 */
export function useOpenRules(tokenId: bigint, commitment: Hex | null, expiry: bigint, asOwner: boolean) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sign = useCallback((message: string) => signMessageAsync({ message }), [signMessageAsync]);

  const open = async () => {
    if (!commitment || !address) return;
    setBusy(true);
    setError("");
    try {
      if (asOwner) {
        const salt = saltFrom(await sign(SALT_MESSAGE), expiry);
        const rules = recoverRules(commitment, salt);
        if (!rules) throw new Error("These rules were not made with this wallet's key.");
        setOpened({ rules, salt });
      } else {
        const out = await openRules({ tokenId, commitment, reader: address, signMessage: sign });
        if (!out) throw new Error("The owner has not sealed the rules for the heirs yet.");
        setOpened(out);
      }
    } catch (e) {
      setError(friendlyError(e, "The rules could not be opened."));
    } finally {
      setBusy(false);
    }
  };

  return { opened, open, busy, error, sign };
}

const AUDIENCE = ["Family only", "Anyone", "Nobody"];
const PURPOSE = ["Private", "Commercial"];

export function RulesList({ rules }: { rules: PrivateRules }) {
  return (
    <dl className="mt-4 divide-y divide-border/70">
      {[
        ["May be recreated", rules.scopes.join(", ") || "nothing"],
        ["Who may summon", AUDIENCE[rules.audience]],
        ["For what", PURPOSE[rules.purpose]],
      ].map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-ash-400">{k}</dt>
          <dd className="text-right font-display text-xl capitalize text-bone">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The consent page's rules card for a token with private rules */
export function PrivateRulesCard(props: { tokenId: bigint; commitment: Hex; expiry: bigint; isOwner: boolean; isHeir: boolean; alive: boolean }) {
  const { opened, open, busy, error, sign } = useOpenRules(props.tokenId, props.commitment, props.expiry, props.isOwner);
  const { address } = useAccount();
  const [sealing, setSealing] = useState<"idle" | "busy" | "done">("idle");
  const [sealError, setSealError] = useState("");
  const vaultIndex = useSetVaultIndex();

  const reseal = async () => {
    if (!opened || !address) return;
    setSealing("busy");
    setSealError("");
    try {
      const out = await sealRules({ tokenId: props.tokenId, rules: opened.rules, salt: opened.salt, owner: address, signMessage: sign });
      vaultIndex.setVaultIndex(props.tokenId, out.indexCid);
      setSealing("done");
    } catch (e) {
      setSealError(friendlyError(e, "The rules could not be sealed."));
      setSealing("idle");
    }
  };

  return (
    <div>
      <p className="mt-6 text-sm text-ash-400">
        These rules are private. The chain holds only their fingerprint, and anyone asking for a pass must prove the request fits them.
      </p>
      <p className="mt-3 break-all font-mono text-xs text-ash-400">{props.commitment}</p>
      <dl className="mt-4 divide-y divide-border/70">
        <div className="flex items-baseline justify-between gap-4 py-3">
          <dt className="text-sm text-ash-400">Rules expire</dt>
          <dd className="text-right font-display text-xl text-bone">{new Date(Number(props.expiry) * 1000).toLocaleDateString()}</dd>
        </div>
      </dl>
      {opened ? (
        <>
          <RulesList rules={opened.rules} />
          {props.isOwner && props.alive && (
            <div className="mt-4">
              <button type="button" className="btn-secondary h-9 px-3 text-sm" disabled={sealing !== "idle"} onClick={reseal}>
                {sealing === "busy" ? "Sealing…" : sealing === "done" ? "Sealed for your heirs" : "Seal them for my heirs again"}
              </button>
              <p className="mt-2 text-xs text-ash-400">Only needed if sealing failed when you created them.</p>
            </div>
          )}
        </>
      ) : (
        (props.isOwner || props.isHeir) && (
          <button type="button" className="btn-secondary mt-4 h-9 px-3 text-sm" disabled={busy} onClick={open}>
            {busy ? "Opening…" : "Show the rules"}
          </button>
        )
      )}
      {(error || sealError) && <p role="alert" className="mt-3 text-sm text-bone">{error || sealError}</p>}
    </div>
  );
}
