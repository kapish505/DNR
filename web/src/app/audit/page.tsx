"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePublicClient } from "wagmi";
import { chain, txUrl } from "@/lib/chain";
import { formatDistanceToNow } from "date-fns";
import { Address } from "viem";
import { getDeployBlock, pagedLogs, logsClient } from "@/lib/chainStats";
import { consentTokenAbi, summoningPassAbi } from "@/generated/abis";
import { Quill } from "@/components/svg/Quill";
import { Heart } from "@/components/svg/Heart";
import { Candle } from "@/components/svg/Candle";
import { Skull } from "@/components/svg/Skull";
import { CrystalBall } from "@/components/svg/CrystalBall";
import { X } from "@/components/svg/X";
import { Book } from "@/components/svg/Book";

interface AuditEvent {
  id: string;
  type: "ConsentCreated" | "Heartbeat" | "DeathAttestation" | "StateChanged" | "PassMinted" | "PassRevoked";
  tokenId: string;
  passId?: string;
  blockNumber: bigint;
  timestamp: number;
  transactionHash: string;
  details: Record<string, any>;
}

export default function AuditLogPage() {
  const publicClient = usePublicClient({ chainId: chain.id });
  
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>("all");
  const [filterTokenId, setFilterTokenId] = useState<string>("");
  const [filterPassId, setFilterPassId] = useState<string>("");

  const CONSENT_TOKEN_ADDRESS = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
  const SUMMONING_PASS_ADDRESS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;

  useEffect(() => {
    if (!publicClient || !CONSENT_TOKEN_ADDRESS || !SUMMONING_PASS_ADDRESS) return;

    const client = logsClient;

    async function fetchEvents() {
      setLoading(true);
      try {
        const fromBlock = getDeployBlock();
        const toBlock = await client.getBlockNumber();

        const [mints, heartbeats, attestations, stateChanges, passMints, passRevokes] =
          await Promise.all([
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: CONSENT_TOKEN_ADDRESS,
                  abi: consentTokenAbi,
                  eventName: "Transfer",
                  args: { from: "0x0000000000000000000000000000000000000000" },
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: CONSENT_TOKEN_ADDRESS,
                  abi: consentTokenAbi,
                  eventName: "Heartbeat",
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: CONSENT_TOKEN_ADDRESS,
                  abi: consentTokenAbi,
                  eventName: "DeathAttestation",
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: CONSENT_TOKEN_ADDRESS,
                  abi: consentTokenAbi,
                  eventName: "StateChanged",
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: SUMMONING_PASS_ADDRESS,
                  abi: summoningPassAbi,
                  eventName: "PassMinted",
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
            pagedLogs(
              (from, to) =>
                client.getContractEvents({
                  address: SUMMONING_PASS_ADDRESS,
                  abi: summoningPassAbi,
                  eventName: "PassRevoked",
                  fromBlock: from,
                  toBlock: to,
                }),
              fromBlock,
              toBlock
            ),
          ]);

        type Raw = {
          type: AuditEvent["type"];
          tokenId: string;
          passId?: string;
          blockNumber: bigint;
          transactionHash: string;
          logIndex: number;
          details: Record<string, any>;
        };

        const raw: Raw[] = [
          ...mints.map((log) => ({
            type: "ConsentCreated" as const,
            tokenId: String(log.args.tokenId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: { owner: log.args.to },
          })),
          ...heartbeats.map((log) => ({
            type: "Heartbeat" as const,
            tokenId: String(log.args.tokenId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: { epoch: String(log.args.newEpoch) },
          })),
          ...attestations.map((log) => ({
            type: "DeathAttestation" as const,
            tokenId: String(log.args.tokenId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: { heir: log.args.heir, attestations: String(log.args.attestationCount) },
          })),
          ...stateChanges.map((log) => ({
            type: "StateChanged" as const,
            tokenId: String(log.args.tokenId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: { newState: log.args.newState === 1 ? "DECEASED" : "ALIVE" },
          })),
          ...passMints.map((log) => ({
            type: "PassMinted" as const,
            tokenId: String(log.args.consentTokenId),
            passId: String(log.args.passId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: {
              grantee: log.args.grantee,
              scopes: (log.args.scopes ?? []).join(", "),
              expires: new Date(Number(log.args.expiry) * 1000).toISOString(),
            },
          })),
          ...passRevokes.map((log) => ({
            type: "PassRevoked" as const,
            tokenId: String(log.args.consentTokenId),
            passId: String(log.args.passId),
            blockNumber: log.blockNumber,
            transactionHash: log.transactionHash,
            logIndex: log.logIndex,
            details: { revoker: log.args.revoker },
          })),
        ];

        // One block lookup per distinct block for timestamps
        const blockNumbers = Array.from(new Set(raw.map((e) => e.blockNumber)));
        const blocks = await Promise.all(
          blockNumbers.map((blockNumber) => client.getBlock({ blockNumber }))
        );
        const timeByBlock = new Map(
          blocks.map((b) => [b.number, Number(b.timestamp) * 1000] as const)
        );

        const allEvents: AuditEvent[] = raw.map((e) => ({
          id: `${e.transactionHash}-${e.logIndex}`,
          type: e.type,
          tokenId: e.tokenId,
          passId: e.passId,
          blockNumber: e.blockNumber,
          timestamp: timeByBlock.get(e.blockNumber) ?? 0,
          transactionHash: e.transactionHash,
          details: e.details,
        }));

        allEvents.sort((a, b) => b.timestamp - a.timestamp);
        setEvents(allEvents);
      } catch (error) {
        console.error("Failed to fetch events:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchEvents();
  }, [publicClient, CONSENT_TOKEN_ADDRESS, SUMMONING_PASS_ADDRESS]);

  const filteredEvents = events.filter((event) => {
    if (filterType !== "all" && event.type !== filterType) return false;
    if (filterTokenId && event.tokenId !== filterTokenId) return false;
    if (filterPassId && event.passId !== filterPassId) return false;
    return true;
  });

  const short = (v: unknown) => {
    const x = String(v ?? "");
    return x.startsWith("0x") && x.length > 14 ? `${x.slice(0, 6)}…${x.slice(-4)}` : x;
  };

  // Each event, written as a line in the book
  const sentence = (e: AuditEvent) => {
    const d = e.details as Record<string, any>;
    switch (e.type) {
      case "ConsentCreated":
        return <>Consent token <b>#{e.tokenId}</b> was written by {short(d.owner)}.</>;
      case "Heartbeat":
        return <>Token <b>#{e.tokenId}</b> answered: still here.</>;
      case "DeathAttestation":
        return <>Heir {short(d.heir)} lit candle <b>{d.attestations}</b> for token #{e.tokenId}.</>;
      case "StateChanged":
        return d.newState === "DECEASED"
          ? <>Token <b>#{e.tokenId}</b> came to rest. Its rules passed to the heirs.</>
          : <>Token #{e.tokenId} changed state.</>;
      case "PassMinted":
        return <>Summoning pass <b>#{e.passId}</b> granted to {short(d.grantee)}, for <span className="capitalize">{d.scopes}</span>.</>;
      case "PassRevoked":
        return <>Pass <b>#{e.passId}</b> was revoked by {short(d.revoker)}. The voice went silent.</>;
      default:
        return <>{e.type}</>;
    }
  };

  const icon = (type: string) => {
    switch (type) {
      case "ConsentCreated":
        return <Quill className="h-4 w-4" />;
      case "Heartbeat":
        return <Heart className="h-4 w-4" beating />;
      case "DeathAttestation":
        return <Candle lit className="h-5 w-3" />;
      case "StateChanged":
        return <Skull className="h-4 w-4" />;
      case "PassMinted":
        return <CrystalBall className="h-4 w-4" />;
      case "PassRevoked":
        return <X className="h-4 w-4" />;
      default:
        return <Book className="h-4 w-4" />;
    }
  };

  const TYPES: [string, string][] = [
    ["all", "Everything"],
    ["ConsentCreated", "Written"],
    ["Heartbeat", "Heartbeats"],
    ["DeathAttestation", "Candles"],
    ["StateChanged", "At rest"],
    ["PassMinted", "Passes"],
    ["PassRevoked", "Revoked"],
  ];

  const filtersOn = filterType !== "all" || !!filterTokenId || !!filterPassId;

  return (
    <main className="container pb-28 pt-14">
      <header className="max-w-3xl">
        <p className="eyebrow">Public record · Ethereum Sepolia</p>
        <h1 className="mt-5 text-display-xl text-bone">
          Book of the <span className="text-ember">Dead</span>
        </h1>
        <p className="mt-6 text-lg leading-relaxed text-ash-200">
          Each rule written, heartbeat sent, candle lit, pass granted and pass revoked is listed here. Nobody can
          edit these entries, including us.
        </p>
      </header>

      {/* Filters */}
      <section className="mt-12 flex flex-col gap-5 border-y border-bone/[0.08] py-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Event type">
          {TYPES.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilterType(key)}
              aria-pressed={filterType === key}
              className={`h-9 rounded-md border px-3 text-sm transition-colors duration-150 ${
                filterType === key ? "border-bone/50 bg-bone/10 text-bone" : "border-bone/10 bg-ash-800 text-ash-200 hover:border-bone/20"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-3">
          <label className="sr-only" htmlFor="filter-token">Consent token ID</label>
          <input id="filter-token" value={filterTokenId} onChange={(e) => setFilterTokenId(e.target.value)} placeholder="Token #" className="input h-9 w-28 py-0 text-sm" />
          <label className="sr-only" htmlFor="filter-pass">Pass ID</label>
          <input id="filter-pass" value={filterPassId} onChange={(e) => setFilterPassId(e.target.value)} placeholder="Pass #" className="input h-9 w-28 py-0 text-sm" />
        </div>
      </section>

      <div className="mt-6 flex items-center justify-between text-sm text-ash-400">
        <span aria-live="polite">{loading ? "Reading the book…" : `${filteredEvents.length} events found`}</span>
        {filtersOn && (
          <button
            onClick={() => {
              setFilterType("all");
              setFilterTokenId("");
              setFilterPassId("");
            }}
            className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors duration-150 hover:decoration-bone"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* The entries */}
      {loading ? (
        <div className="mt-10 space-y-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-bone/[0.08] bg-ash-900" />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="mt-16 text-center">
          <Book className="mx-auto h-12 w-12 text-ash-600" />
          <p className="mt-6 font-display text-3xl text-ash-200">
            {events.length === 0 ? "The book is still blank" : "No entries match"}
          </p>
          {events.length === 0 && (
            <Link href="/consent/create" className="btn-primary mt-8">Write the first rules</Link>
          )}
        </div>
      ) : (
        <ol className="relative mt-10 border-l border-bone/10 pl-8">
          {filteredEvents.map((event, i) => (
            <li key={event.id} className="relative pb-8 animate-ink" style={{ animationDelay: `${Math.min(i, 6) * 50}ms` }}>
              <span
                className={`absolute -left-[45px] flex h-8 w-8 items-center justify-center rounded-full border bg-stone ${
                  event.type === "PassRevoked" ? "border-ash-600 text-ash-400" : event.type === "StateChanged" ? "border-bone/50 text-bone" : "border-amber/50 text-amber"
                }`}
                aria-hidden="true"
              >
                {icon(event.type)}
              </span>
              <p className="font-display text-2xl leading-snug text-bone [&_b]:font-semibold">{sentence(event)}</p>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ash-400">
                <span>{formatDistanceToNow(event.timestamp, { addSuffix: true })}</span>
                <span className="font-mono">block {event.blockNumber.toString()}</span>
                <a href={txUrl(event.transactionHash)} target="_blank" rel="noopener noreferrer" className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors duration-150 hover:decoration-bone">
                  View on Etherscan
                </a>
                <Link href={`/consent/${event.tokenId}`} className="hover:text-bone">Token #{event.tokenId}</Link>
              </p>
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}
