"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { isOn } from "@config/features";
import { sealMemories } from "@/lib/vault/client";
import { CONSENT_SENTENCE, startRecording, wavSeconds } from "@/lib/audio";
import { useSetVaultIndex } from "@/hooks/useVaultIndex";
import { friendlyError } from "@/lib/errors";
import { TxError } from "@/components/site/TxError";

const MIN_SECONDS = 5;
const MAX_SECONDS = 25;

/**
 * Spec 10, owner while alive: record one sample of their own voice, reading a consent sentence aloud,
 * and seal it in the vault under the voice scope. It is released only to the grantee of a valid pass,
 * and used only to speak that séance's replies (no voice model is created or stored anywhere).
 */
export function VoiceSample({ tokenId }: { tokenId: bigint }) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const index = useSetVaultIndex();
  const [state, setState] = useState<"idle" | "recording" | "recorded" | "sealing" | "sealed">("idle");
  const [wav, setWav] = useState<Uint8Array | null>(null);
  const [error, setError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<{ stop: () => Promise<Uint8Array> } | null>(null);
  const url = useRef<string | null>(null);

  useEffect(() => {
    if (state !== "recording") return;
    const started = Date.now();
    const t = window.setInterval(() => {
      const s = (Date.now() - started) / 1000;
      setSeconds(s);
      if (s >= MAX_SECONDS) void stop();
    }, 250);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  useEffect(() => () => void (url.current && URL.revokeObjectURL(url.current)), []);

  if (!isOn("ownVoice")) return null;

  const start = async () => {
    setError("");
    try {
      recorder.current = await startRecording();
      setSeconds(0);
      setState("recording");
    } catch (e) {
      setError(friendlyError(e, "The microphone could not be opened. Allow it for this site and try again."));
    }
  };

  async function stop() {
    if (!recorder.current) return;
    const r = recorder.current;
    recorder.current = null;
    try {
      const out = await r.stop();
      if (wavSeconds(out) < MIN_SECONDS) {
        setState("idle");
        return setError(`Read the whole sentence: at least ${MIN_SECONDS} seconds.`);
      }
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(new Blob([new Uint8Array(out)], { type: "audio/wav" }));
      setWav(out);
      setState("recorded");
    } catch (e) {
      setState("idle");
      setError(friendlyError(e, "The recording could not be read. Try again."));
    }
  }

  const seal = async () => {
    if (!wav || !address) return;
    setState("sealing");
    setError("");
    try {
      const out = await sealMemories({
        summoningPass: process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS!,
        tokenId: tokenId.toString(),
        scope: "voice",
        bytes: wav,
        filename: "voice.wav",
        ownerAddress: address,
        signMessage: (message) => signMessageAsync({ message }),
      });
      index.setVaultIndex(tokenId, out.indexCid);
      setState("sealed");
    } catch (e) {
      setState("recorded");
      setError(friendlyError(e, "Your voice could not be sealed. Try again."));
    }
  };

  return (
    <section className="card mb-8">
      <TxError error={index.error} />
      <p className="eyebrow">Your own voice</p>
      <h2 className="mt-2 font-display text-3xl text-bone">Leave your voice, on your terms</h2>
      <p className="mt-3 max-w-2xl text-sm text-ash-400">
        Read the sentence below aloud. The recording is sealed like your other memories, and only someone holding a valid pass with
        the voice scope can open it. Their replies are then spoken in your voice by an open-source model (Chatterbox), one reply at a
        time: no copy of your voice is trained or kept. Without the voice scope, a stock voice is used.
      </p>
      <blockquote className="mt-5 border-l-2 border-bone/30 pl-4 font-display text-xl leading-relaxed text-bone">{CONSENT_SENTENCE}</blockquote>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {state === "recording" ? (
          <button type="button" className="btn-primary" onClick={() => void stop()}>
            Stop ({Math.floor(seconds)}s)
          </button>
        ) : (
          <button type="button" className="btn-secondary" onClick={start} disabled={state === "sealing"}>
            {wav ? "Record again" : "Record"}
          </button>
        )}
        {wav && state !== "recording" && url.current && <audio controls src={url.current} className="h-10" aria-label="Your recording" />}
        {(state === "recorded" || state === "sealing") && (
          <button type="button" className="btn-primary" onClick={seal} disabled={state === "sealing"}>
            {state === "sealing" ? "Sealing…" : "Seal my voice"}
          </button>
        )}
      </div>
      <div aria-live="polite" className="mt-4 text-sm">
        {state === "sealed" && (
          <p className="text-amber">
            Sealed.{" "}
            {index.isPending || index.isConfirming ? "Recording where it is kept on chain…" : index.isSuccess ? "Its location is recorded on chain." : ""}
          </p>
        )}
        {error && <p role="alert" className="text-bone">{error}</p>}
      </div>
    </section>
  );
}
