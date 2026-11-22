import { useReadContract, useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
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

export function useProposePass() {
  const { writeContract, data: hash, error, isPending } = useWriteContract();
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
  }) => {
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

export function useApprovePass() {
  const { writeContract, data: hash, error, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess } = useWaitForTransactionReceipt({
    hash,
  });

  const approvePass = (proposalId: bigint) => {
    writeContract({
      address: SUMMONING_PASS_ADDRESS,
      abi: summoningPassAbi,
      functionName: 'approvePass',
      args: [proposalId],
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
  const { writeContract, data: hash, error, isPending } = useWriteContract();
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
