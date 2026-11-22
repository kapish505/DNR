import { useWatchContractEvent } from 'wagmi';
import { Address } from 'viem';
import { consentTokenAbi, summoningPassAbi } from '@/generated/abis';

const CONSENT_TOKEN_ADDRESS = process.env.NEXT_PUBLIC_CONSENT_TOKEN_ADDRESS as Address;
const SUMMONING_PASS_ADDRESS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;

export function useWatchHeartbeat(
  tokenId: bigint,
  onHeartbeat: (timestamp: bigint) => void
) {
  useWatchContractEvent({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    eventName: 'Heartbeat',
    onLogs(logs) {
      logs.forEach((log) => {
        if (log.args.tokenId === tokenId) {
          onHeartbeat(log.args.timestamp!);
        }
      });
    },
  });
}

export function useWatchDeathAttestation(
  tokenId: bigint,
  onAttestation: (heir: Address, count: bigint) => void
) {
  useWatchContractEvent({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    eventName: 'DeathAttestation',
    onLogs(logs) {
      logs.forEach((log) => {
        if (log.args.tokenId === tokenId) {
          onAttestation(log.args.heir!, log.args.attestationCount!);
        }
      });
    },
  });
}

export function useWatchStateChange(
  tokenId: bigint,
  onStateChange: (newState: number) => void
) {
  useWatchContractEvent({
    address: CONSENT_TOKEN_ADDRESS,
    abi: consentTokenAbi,
    eventName: 'StateChanged',
    onLogs(logs) {
      logs.forEach((log) => {
        if (log.args.tokenId === tokenId) {
          onStateChange(log.args.newState!);
        }
      });
    },
  });
}

export function useWatchPassMinted(
  consentTokenId: bigint,
  onPassMinted: (passId: bigint, grantee: Address) => void
) {
  useWatchContractEvent({
    address: SUMMONING_PASS_ADDRESS,
    abi: summoningPassAbi,
    eventName: 'PassMinted',
    onLogs(logs) {
      logs.forEach((log) => {
        if (log.args.consentTokenId === consentTokenId) {
          onPassMinted(log.args.passId!, log.args.grantee!);
        }
      });
    },
  });
}

export function useWatchPassRevoked(
  passId: bigint,
  onRevoked: (event: { transactionHash: `0x${string}` | null }) => void
) {
  useWatchContractEvent({
    address: SUMMONING_PASS_ADDRESS,
    abi: summoningPassAbi,
    eventName: 'PassRevoked',
    onLogs(logs) {
      logs.forEach((log) => {
        if (log.args.passId === passId) {
          onRevoked({ transactionHash: log.transactionHash });
        }
      });
    },
  });
}

// Hook for fetching all events for audit log
export function useAuditLogEvents() {
  // This would use viem's getLogs or a subgraph
  // For now, returning structure
  return {
    events: [],
    isLoading: true,
    error: null,
  };
}
