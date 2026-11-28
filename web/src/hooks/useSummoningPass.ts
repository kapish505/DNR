import { useReadContract, useWaitForTransactionReceipt } from 'wagmi';
import { useDnrWrite } from './useDnrWrite';
import { Address } from 'viem';
import { summoningPassAbi } from '@/generated/abis';

const SUMMONING_PASS_ADDRESS = process.env.NEXT_PUBLIC_SUMMONING_PASS_ADDRESS as Address;

export function useIsPassValid(passId: bigint) {
  return useReadContract({
    address: SUMMONING_PASS_ADDRESS,
    abi: summoningPassAbi,
    functionName: 'isValid',
    args: [passId],
    query: {
      refetchInterval: 5000, // Poll every 5 seconds
    },
  });
}

export function usePassDetails(passId: bigint) {
  return useReadContract({
    address: SUMMONING_PASS_ADDRESS,
    abi: summoningPassAbi,
    functionName: 'getPassDetails',
    args: [passId],
    query: {
      select: (data) => {
        const [consentTokenId, grantee, expiry, scopes, audience, purpose, revoked] = data as [
          bigint,
          Address,
          bigint,
          string[],
          number,
          number,
          boolean
        ];
        return {
          consentTokenId,
          grantee,
          expiry,
          scopes,
          audience,
          purpose,
          revoked,
        };
      },
    },
  });
}

export function usePassOwner(passId: bigint) {
  return useReadContract({
    address: SUMMONING_PASS_ADDRESS,
    abi: summoningPassAbi,
    functionName: 'ownerOf',
    args: [passId],
  });
}

// Spec 11: measured on Sepolia (2026-11-27): ~5.81M gas at threshold 1 (verify + mint), vs ~3.46M in
// Foundry. Fixed, so a lagging node's estimate cannot underprice it.
const PROPOSE_WITH_PROOF_GAS_LIMIT = 8_000_000n;

export function useProposePass() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const proposePass = async (params: {
    consentTokenId: bigint;
    grantee: Address;
    expiry: bigint;
    scopes: string[];
    audience: number;
    purpose: number;
    /** Spec 11: a zero-knowledge proof that the request fits the token's private rules */
    proof?: `0x${string}`;
  }) => {
    if (params.proof) {
      writeContract({
        address: SUMMONING_PASS_ADDRESS,
        abi: summoningPassAbi,
        functionName: 'proposePassWithProof',
        args: [params.consentTokenId, params.grantee, params.expiry, params.scopes, params.audience, params.purpose, params.proof],
        gas: PROPOSE_WITH_PROOF_GAS_LIMIT,
      });
      return;
    }
    writeContract({
      address: SUMMONING_PASS_ADDRESS,
      abi: summoningPassAbi,
      functionName: 'proposePass',
      args: [
        params.consentTokenId,
        params.grantee,
        params.expiry,
        params.scopes,
        params.audience,
        params.purpose,
      ],
    });
  };

  return {
    proposePass,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  };
}

// Measured on Sepolia (2026-11-27): the final approval, which mints the pass, uses ~1.34-1.44M gas;
// a threshold-1 proposal that mints measured ~2.13M (2026-11-28). 3M leaves room.
const APPROVE_GAS_LIMIT = 3_000_000n;

export function useApprovePass() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const approvePass = (proposalId: bigint) => {
    writeContract({
      address: SUMMONING_PASS_ADDRESS,
      abi: summoningPassAbi,
      functionName: 'approvePass',
      args: [proposalId],
      // The final approval also mints the pass: estimate on a lagging node prices only the cheap path
      gas: APPROVE_GAS_LIMIT,
    });
  };

  return {
    approvePass,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  };
}

export function useRevokePass() {
  const { writeContract, data: hash, error, isPending } = useDnrWrite();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const revokePass = (passId: bigint) => {
    writeContract({
      address: SUMMONING_PASS_ADDRESS,
      abi: summoningPassAbi,
      functionName: 'revokePass',
      args: [passId],
    });
  };

  return {
    revokePass,
    hash,
    isPending,
    isConfirming,
    isSuccess,
    error,
  };
}
