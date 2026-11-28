"use client";

import { useState, useEffect, useRef } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { notFound, useParams, useRouter } from "next/navigation";
import { useAccount, useSignMessage } from "wagmi";
import Link from "next/link";
import { SignInGate } from "@/components/SignInGate";
import { keccak256, toHex } from "viem";
import { useIsPassValid, usePassDetails } from "@/hooks/useSummoningPass";
import { useWatchPassRevoked } from "@/hooks/useContractEvents";
import { Candle } from "@/components/svg/Candle";
import { Smoke } from "@/components/svg/Smoke";
import { Ghost } from "@/components/svg/Ghost";
import { User } from "@/components/svg/User";
import { Speaker } from "@/components/svg/Speaker";
import { txUrl } from "@/lib/chain";
import { openVault, openVaultBytes } from "@/lib/vault/client";
import { isOn } from "@config/features";
import { bytesToBase64, base64ToBytes } from "@/lib/vault/crypto";
import { friendlyError } from "@/lib/errors";

interface Message {
  role: "user" | "assistant";
  content: string[];
}

export default function SeancePage() {
  const { authenticated, getAccessToken } = usePrivy();
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const params = useParams();
  const router = useRouter();
  // A mistyped id gets the headstone 404, not a crash
  if (!/^\d+$/.test(String(params.passId))) notFound();
  const passId = BigInt(params.passId as string);

  // Contract reads with refetch every 2s for live validity
  const { data: isValid, refetch: refetchValidity } = useIsPassValid(passId);
  const { data: passDetails } = usePassDetails(passId);

  // Local state
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [passRevoked, setPassRevoked] = useState(false);
  const [revokeHash, setRevokeHash] = useState<string | null>(null);
  const [showRevocationMessage, setShowRevocationMessage] = useState(false);
  // A failure that is not a revocation: shown as a note from the medium, never silently dropped
  const [hiccup, setHiccup] = useState<string | null>(null);
  const [playingMessageIndex, setPlayingMessageIndex] = useState<number | null>(null);
  // Spec 10: the owner's own voice sample, opened from the vault for this pass (null = stock voice)
  const voiceSample = useRef<string | null>(null);
  const [ownVoice, setOwnVoice] = useState(false);
  const [voiced, setVoiced] = useState<Record<number, { url: string; manifestHash: string }>>({});
  const [voicing, setVoicing] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [memories, setMemories] = useState<string[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const validityCheckInterval = useRef<NodeJS.Timeout>();

  // Parse pass details
  const grantee = passDetails?.grantee;
  const scopes = passDetails?.scopes || [];
  const expiry = passDetails?.expiry || BigInt(0);
  const consentTokenId = passDetails?.consentTokenId || BigInt(0);

  // Check if current user is grantee
  const isGrantee = grantee?.toLowerCase() === address?.toLowerCase();

  // Calculate flame height based on time remaining
  const now = Date.now() / 1000;
  const timeRemaining = Number(expiry) - now;
  const totalTime = 30 * 24 * 60 * 60; // 30 days in seconds
  const flameHeight = Math.max(0, Math.min(1, timeRemaining / totalTime));

  // Initialize seance with grantee signature
  useEffect(() => {
    if (!authenticated || !isGrantee || initialized || !passDetails) return;

    const initSeance = async () => {
      try {
        const timestamp = Math.floor(Date.now() / 1000);
        const challengeMessage = `seance-init-${passId}-${timestamp}`;
        const messageHash = keccak256(toHex(challengeMessage));

        const signature = await signMessageAsync({ message: { raw: messageHash } });

        const response = await fetch(`/api/seance/${passId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            passId: passId.toString(),
            granteeSignature: signature,
            timestamp,
          }),
        });

        if (!response.ok) {
          const error = await response.json();
          setShowRevocationMessage(true);
          console.error("Failed to initialize seance:", error);
          return;
        }

        const data = await response.json();
        setSessionToken(data.sessionToken);

        // Open the vault for the text scope with the grantee's own signature.
        // The gate releases plaintext only while the pass is valid.
        let released: string[] = [];
        let vaultNote = "";
        if (scopes.includes("text")) {
          try {
            const text = await openVault({
              passId: passId.toString(),
              scope: "text",
              granteeAddress: address!,
              signMessage: (message) => signMessageAsync({ message }),
            });
            released = text
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean)
              .slice(0, 200);
            if (released.length === 0) vaultNote = "The vault is empty.";
          } catch (vaultError) {
            console.error("Vault read failed:", vaultError);
            vaultNote = friendlyError(vaultError, "The vault would not open.");
          }
        }
        // Spec 10: with the voice scope, open the owner's own voice sample (absent = stock voice)
        if (isOn("ownVoice") && scopes.includes("voice")) {
          try {
            const sample = await openVaultBytes({
              passId: passId.toString(),
              scope: "voice",
              granteeAddress: address!,
              signMessage: (message) => signMessageAsync({ message }),
            });
            voiceSample.current = bytesToBase64(sample);
            setOwnVoice(true);
          } catch (voiceError) {
            console.info("No own voice for this pass:", voiceError);
          }
        }

        setMemories(released);
        setInitialized(true);

        setMessages([
          {
            role: "assistant",
            content: [
              released.length > 0
                ? `I have been summoned. ${released.length} ${released.length === 1 ? "memory was" : "memories were"} released from the vault under this pass.`
                : `I have been summoned, but no memories were released. ${vaultNote}`.trim(),
            ],
          },
        ]);
      } catch (error) {
        console.error("Seance initialization failed:", error);
        setHiccup(friendlyError(error, "The candle would not light. Refresh to try again."));
      }
    };

    initSeance();
  }, [authenticated, isGrantee, initialized, passDetails, passId, scopes, address, signMessageAsync]);

  // Watch for pass revocation
  useWatchPassRevoked(passId, (event) => {
    setPassRevoked(true);
    setRevokeHash(event.transactionHash);
    setShowRevocationMessage(true);
  });

  // Poll validity every 2 seconds
  useEffect(() => {
    validityCheckInterval.current = setInterval(() => {
      refetchValidity();
    }, 2000);

    return () => {
      if (validityCheckInterval.current) {
        clearInterval(validityCheckInterval.current);
      }
    };
  }, [refetchValidity]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Voice: the browser's own speech synthesis. A stock voice, no server, no cloning.
  const playVoice = (text: string, index: number) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/\s*[—-]\s*Synthetic recreation.*$/s, ""));
    utterance.rate = 0.92;
    utterance.pitch = 0.95;
    utterance.onend = () => setPlayingMessageIndex(null);
    utterance.onerror = () => setPlayingMessageIndex(null);
    setPlayingMessageIndex(index);
    window.speechSynthesis.speak(utterance);
  };

  // Specs 10 and 13: the reply in the owner's own voice, made and signed on the server for this pass
  const playOwnVoice = async (text: string, index: number) => {
    const ready = voiced[index];
    const play = (url: string) => {
      audioRef.current?.pause();
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setPlayingMessageIndex(null);
      setPlayingMessageIndex(index);
      void audio.play();
    };
    if (ready) return play(ready.url);
    if (!voiceSample.current || !sessionToken) return playVoice(text, index);
    setVoicing(index);
    try {
      const res = await fetch(`/api/voice/${passId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionToken, text: text.replace(/\s*[—-]\s*Synthetic recreation.*$/s, ""), sample: voiceSample.current }),
      });
      const out = await res.json();
      if (!res.ok) {
        if (out.error === "pass_invalid") setPassRevoked(true);
        setHiccup(out.message || "Their voice is resting. Here it is in a stock voice.");
        return playVoice(text, index);
      }
      const url = URL.createObjectURL(new Blob([new Uint8Array(base64ToBytes(out.audio))], { type: "audio/wav" }));
      setVoiced((v) => ({ ...v, [index]: { url, manifestHash: out.manifestHash } }));
      play(url);
    } catch {
      playVoice(text, index);
    } finally {
      setVoicing(null);
    }
  };

  // A revoked or expired pass silences the voice mid-word, like the text
  useEffect(() => {
    if (passRevoked || isValid === false) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
      audioRef.current?.pause();
      setPlayingMessageIndex(null);
    }
  }, [passRevoked, isValid]);

  useEffect(() => () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || streaming || !sessionToken) return;

    const userMessage: Message = {
      role: "user",
      content: [input],
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setHiccup(null);
    setStreaming(true);
    let placeholderAdded = false;

    try {
      // Build messages array for API
      const apiMessages = [...messages, userMessage].map((msg) => ({
        role: msg.role,
        content: msg.content.map((text) => ({ text })),
      }));

      const response = await fetch(`/api/seance/${passId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken,
          messages: apiMessages,
          memories,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (error.type === "revoked" || error.error === "scope_missing") {
          setPassRevoked(true);
          setShowRevocationMessage(true);
          return;
        }
        throw Object.assign(new Error(error.message || "No answer came"), { code: error.error, status: response.status });
      }

      // Stream response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantContent = "";

      // Add assistant message placeholder
      placeholderAdded = true;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: [""],
        },
      ]);

      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              break;
            }

            try {
              const parsed = JSON.parse(data);

              if (parsed.type === "text") {
                assistantContent += parsed.text;
                // Update last message with ink-streaming animation
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    role: "assistant",
                    content: [assistantContent],
                  };
                  return updated;
                });
              } else if (parsed.type === "error") {
                setHiccup(friendlyError(parsed.error, "The medium lost the thread. Ask again."));
              } else if (parsed.type === "revoked") {
                setPassRevoked(true);
                setRevokeHash(parsed.revokeHash || null);
                setShowRevocationMessage(true);
                // Fade last message to ash
                // Keep the words already spoken, cut off mid-sentence
                setMessages((prev) => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last?.role === "assistant") {
                    updated[updated.length - 1] = { ...last, content: [last.content.join("").trimEnd() + "…"] };
                  }
                  return updated;
                });
                break;
              }
            } catch (e) {
              // Ignore parse errors for incomplete chunks
            }
          }
        }
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      setHiccup(friendlyError(error, "The medium lost the thread. Ask again."));
      // Remove the empty placeholder, keep what the visitor said
      if (placeholderAdded) {
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          return last?.role === "assistant" && !last.content.join("") ? prev.slice(0, -1) : prev;
        });
      }
    } finally {
      setStreaming(false);
    }
  };

  if (!authenticated) {
    return <SignInGate reason="The pass grantee signs in to hold a séance. Only the grantee of a valid pass can summon." />;
  }

  const panel = (title: string, body: string, action: React.ReactNode, visual?: React.ReactNode) => (
    <main className="container flex min-h-[78vh] items-center justify-center py-16">
      <div className="max-w-lg text-center animate-rise">
        {visual && <div className="mb-6 flex justify-center">{visual}</div>}
        <h1 className="text-display-md text-bone">{title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-ash-200">{body}</p>
        <div className="mt-8 flex justify-center">{action}</div>
      </div>
    </main>
  );

  if (!passDetails) {
    return (
      <main className="container flex min-h-[70vh] items-center justify-center">
        <p className="font-display text-2xl text-ash-400" role="status">Finding the pass…</p>
      </main>
    );
  }

  if (!isGrantee) {
    return panel(
      "This pass was not given to you",
      "Only its grantee can hold this séance. Passes cannot be transferred.",
      <Link href="/" className="btn-secondary">Back to home</Link>
    );
  }

  // Revoked or expired after the séance began: keep the room, let the voice stop
  const silenced = passRevoked || (initialized && isValid === false);

  if (!initialized && (isValid === false || passRevoked)) {
    return panel(
      "This candle has gone out",
      `The pass was ${passRevoked ? "revoked" : "revoked or has expired"}. Nothing more will be said under it.`,
      <Link href={`/consent/${consentTokenId}`} className="btn-secondary">View the record</Link>,
      <Candle lit={false} className="h-28 w-14" />
    );
  }

  if (!initialized && hiccup) {
    return panel(
      "The candle sputtered",
      hiccup,
      <button onClick={() => window.location.reload()} className="btn-primary">Light it again</button>,
      <Candle lit={false} className="h-28 w-14" />
    );
  }

  if (!initialized) {
    return (
      <main className="container flex min-h-[78vh] flex-col items-center justify-center text-center">
        <Candle lit flameHeight={flameHeight} className="h-32 w-16" />
        <p className="mt-6 font-display text-3xl text-bone" role="status">Lighting the candle…</p>
        <p className="mt-3 text-sm text-ash-400">Proving you hold the pass, then opening what the pass allows.</p>
      </main>
    );
  }

  const daysLeft = Math.max(0, Math.ceil((Number(expiry) * 1000 - Date.now()) / 86400000));

  return (
    <main className="flex min-h-[calc(100svh-4rem)] flex-col">
      {/* The candle and the pass */}
      <section className="border-b border-bone/[0.08]">
        <div className="container flex flex-wrap items-center justify-between gap-6 py-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              <Candle lit={!silenced} flameHeight={flameHeight} className="h-24 w-12" />
              {silenced && <Smoke className="absolute -top-6 left-1/2 h-10 w-10 -translate-x-1/2" />}
            </div>
            <div>
              <p className="eyebrow">Pass #{passId.toString()} · consent token #{consentTokenId.toString()}</p>
              <h1 className="mt-1 text-display-md text-bone">{silenced ? "Silence" : "The séance"}</h1>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className={silenced ? "badge-revoked" : "badge-summoned"}>
              <Ghost className="h-3.5 w-3.5" /> {silenced ? "Revoked" : "Summoned"}
            </span>
            <p className="text-xs capitalize text-ash-400">
              {scopes.join(", ")} · {silenced ? "pass ended" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
            </p>
          </div>
        </div>
      </section>

      {/* The conversation */}
      <section className="flex-1">
        <div className="container max-w-3xl space-y-8 py-12">
          {messages.map((message, index) => {
            const isLast = index === messages.length - 1;
            if (message.role === "user") {
              return (
                <div key={index} className="flex justify-end animate-ink">
                  <p className="max-w-[80%] rounded-xl rounded-br-sm border border-bone/[0.08] bg-ash-800 px-5 py-3 text-bone">
                    {message.content.join("")}
                  </p>
                </div>
              );
            }
            return (
              <div key={index} className={`flex gap-4 ${silenced && isLast ? "animate-fade-to-ash" : "animate-ink"}`}>
                <Ghost className="mt-1 h-6 w-6 shrink-0 text-bone/70" animated={!silenced} />
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap font-display text-2xl leading-snug text-bone">{message.content.join("")}</p>
                  {scopes.includes("voice") && !silenced && message.content.join("") && (
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <button
                        onClick={() => (ownVoice ? playOwnVoice(message.content.join(""), index) : playVoice(message.content.join(""), index))}
                        disabled={playingMessageIndex !== null || voicing !== null}
                        className="inline-flex items-center gap-2 text-sm text-ash-400 transition-colors duration-150 hover:text-bone disabled:opacity-50"
                      >
                        <Speaker className={`h-4 w-4 ${playingMessageIndex === index || voicing === index ? "animate-pulse" : ""}`} muted={false} />
                        {voicing === index ? "Finding their voice… (up to a minute)" : playingMessageIndex === index ? "Speaking…" : ownVoice ? "Hear it in their voice" : "Hear it"}
                      </button>
                      {voiced[index] && (
                        <a
                          href={voiced[index].url}
                          download={`dnr-pass-${passId}-reply-${index}.wav`}
                          className="text-sm text-ash-400 underline decoration-bone/30 underline-offset-4 hover:text-bone"
                        >
                          Download (signed, AI-generated)
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {hiccup && !silenced && (
            <div className="flex gap-4 animate-ink" role="alert">
              <Ghost className="mt-1 h-6 w-6 shrink-0 text-bone/60" />
              <p className="font-display text-lg italic text-ash-200">{hiccup}</p>
            </div>
          )}
          {streaming && !silenced && (
            <div className="flex items-center gap-3 text-ash-400" aria-live="polite">
              <Ghost className="h-6 w-6" animated />
              <span className="font-display text-lg">Gathering words…</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      </section>

      {/* Speak, or the silence */}
      <section className="sticky bottom-0 border-t border-bone/[0.08] bg-stone">
        <div className="container max-w-3xl py-5">
          {silenced ? (
            <div className="text-center animate-ink" role="status">
              <p className="font-display text-2xl text-bone">The pass was revoked. The voice is silent.</p>
              <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-sm">
                {revokeHash && (
                  <a href={txUrl(revokeHash)} target="_blank" rel="noopener noreferrer" className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors duration-150 hover:decoration-bone">
                    View the revocation on Etherscan
                  </a>
                )}
                <Link href={`/consent/${consentTokenId}`} className="text-ash-200 hover:text-bone">
                  View the record
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSend} className="flex gap-3">
              <label htmlFor="seance-input" className="sr-only">Speak to the persona</label>
              <input
                id="seance-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask what you never got to ask…"
                className="input h-12 flex-1 text-base"
                disabled={streaming}
                autoComplete="off"
              />
              <button type="submit" disabled={streaming || !input.trim()} className="btn-primary h-12 px-6">
                Speak
              </button>
            </form>
          )}
          {!silenced && (
            <p className="mt-3 text-center text-xs text-ash-400">
              A synthetic recreation, limited to what this pass allows. Validity is checked on-chain every two seconds.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
