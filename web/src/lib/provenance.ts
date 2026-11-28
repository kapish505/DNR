import { readFileSync } from 'fs'
import { join } from 'path'
import { createPublicClient, createWalletClient, http, keccak256, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { chain, rpcUrl } from '@/lib/chain'
import { dnrRegistryAbi } from '@/generated/abis'

/**
 * Spec 13, server only: Content Credentials (C2PA) for every AI voice reply.
 *
 * Each WAV gets a C2PA manifest signed by DNR's voice-service certificate. It declares the audio
 * AI-generated (IPTC digitalSourceType trainedAlgorithmicMedia) and names the pass and the consent
 * token. The manifest hash, keccak256 of the WAV's "C2PA" RIFF chunk (exactly the signed manifest
 * store), is recorded on chain in DnrRegistry, which accepts it only while the pass is valid.
 *
 * Uses @contentauth/c2pa-node 0.12 (Builder.newAsync, setIntent, LocalSigner, Reader.fromAsset).
 */

export const AI_GENERATED = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia'
export const DNR_ASSERTION = 'org.donotresurrect.summoning'

export interface SummoningAssertion {
  passId: string
  consentTokenId: string
  consentToken: string
  summoningPass: string
  chainId: number
  registry: string
}

const REGISTRY = process.env.NEXT_PUBLIC_DNR_REGISTRY as Address | undefined
const isSet = (v?: string) => !!v && !v.startsWith('your-')

export const provenanceConfigured = () =>
  isSet(process.env.C2PA_SIGNER_CERT_CHAIN) && isSet(process.env.C2PA_SIGNER_KEY) && isSet(process.env.PROVENANCE_RECORDER_KEY) && !!REGISTRY

type C2pa = typeof import('@contentauth/c2pa-node')
let c2pa: Promise<C2pa> | null = null
const loadC2pa = () => (c2pa ??= import('@contentauth/c2pa-node'))

/** DNR's root certificate (public, in /public/provenance): the only trust anchor a DNR recording needs */
export function dnrRootPem(): string {
  return readFileSync(join(process.cwd(), 'public', 'provenance', 'dnr-root.pem'), 'utf8')
}

/** keccak256 of the WAV's C2PA chunk, or null if the file carries none */
export function manifestHashOf(wav: Uint8Array): Hex | null {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength)
  const tag = (o: number) => String.fromCharCode(wav[o], wav[o + 1], wav[o + 2], wav[o + 3])
  if (wav.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null
  for (let o = 12; o + 8 <= wav.length; ) {
    const len = view.getUint32(o + 4, true)
    if (o + 8 + len > wav.length) return null
    if (tag(o) === 'C2PA') return keccak256(wav.subarray(o + 8, o + 8 + len))
    o += 8 + len + (len & 1)
  }
  return null
}

/** Sign a WAV; returns the signed file and its manifest hash */
export async function signRecording(wav: Uint8Array, about: SummoningAssertion): Promise<{ signed: Uint8Array; manifestHash: Hex }> {
  const { Builder, LocalSigner } = await loadC2pa()
  const signer = LocalSigner.newSigner(
    Buffer.from(process.env.C2PA_SIGNER_CERT_CHAIN!, 'base64'),
    Buffer.from(process.env.C2PA_SIGNER_KEY!, 'base64'),
    'es256'
  )
  const builder = await Builder.newAsync()
  builder.setIntent({ create: AI_GENERATED })
  builder.addAssertion(DNR_ASSERTION, about)
  const output: { buffer: Buffer | null } = { buffer: null }
  builder.sign(signer, { buffer: Buffer.from(wav), mimeType: 'audio/wav' }, output as never)
  const signed = new Uint8Array(output.buffer!)
  const manifestHash = manifestHashOf(signed)
  if (!manifestHash) throw new Error('Signed audio carries no C2PA chunk')
  return { signed, manifestHash }
}

export interface RecordingCheck {
  /** C2PA: "Trusted" (valid and signed under DNR's root), "Valid" (intact, other signer), "Invalid", or "none" */
  state: 'Trusted' | 'Valid' | 'Invalid' | 'none'
  problems: string[]
  aiGenerated: boolean
  summoning: SummoningAssertion | null
  issuer: string | null
  signedAt: string | null
  manifestHash: Hex | null
}

/** Read and validate a recording's Content Credentials, trusting only DNR's root */
export async function readRecording(bytes: Uint8Array, mimeType = 'audio/wav'): Promise<RecordingCheck> {
  const empty: RecordingCheck = { state: 'none', problems: [], aiGenerated: false, summoning: null, issuer: null, signedAt: null, manifestHash: manifestHashOf(bytes) }
  const { Reader, Context } = await loadC2pa()
  let store: any
  try {
    const reader = await Reader.fromAsset({ buffer: Buffer.from(bytes), mimeType }, new Context({ trust: { userAnchors: dnrRootPem() } }))
    if (!reader) return empty
    store = reader.json()
  } catch (e) {
    return { ...empty, problems: [e instanceof Error ? e.message : String(e)] }
  }
  const active = store?.manifests?.[store.active_manifest]
  if (!active) return empty
  const assertions: Array<{ label: string; data: any }> = active.assertions ?? []
  const actions = assertions.filter((a) => a.label.startsWith('c2pa.actions')).flatMap((a) => a.data?.actions ?? [])
  return {
    state: (store.validation_state as RecordingCheck['state']) ?? 'Invalid',
    problems: (store.validation_status ?? []).map((s: { code: string }) => s.code),
    aiGenerated: actions.some((a: any) => a.digitalSourceType === AI_GENERATED),
    summoning: assertions.find((a) => a.label === DNR_ASSERTION)?.data ?? null,
    issuer: active.signature_info?.issuer ?? null,
    signedAt: active.signature_info?.time ?? null,
    manifestHash: manifestHashOf(bytes),
  }
}

const publicClient = createPublicClient({ chain, transport: http(rpcUrl) })

/** Record the manifest hash on chain (DnrRegistry checks the pass is valid at that moment). Returns the tx hash. */
export async function recordOnChain(passId: bigint, manifestHash: Hex): Promise<Hex> {
  const account = privateKeyToAccount(process.env.PROVENANCE_RECORDER_KEY as Hex)
  const wallet = createWalletClient({ account, chain, transport: http(rpcUrl) })
  // Fixed gas (Sepolia storage costs run well above local figures): one storage write, a validity check and a pass read
  return wallet.writeContract({ address: REGISTRY!, abi: dnrRegistryAbi, functionName: 'recordRecording', args: [passId, manifestHash], gas: 600_000n })
}

/** Which pass a manifest hash was recorded under, if any */
export async function recordedPass(manifestHash: Hex): Promise<bigint | null> {
  if (!REGISTRY) return null
  const [recorded, passId] = (await publicClient.readContract({ address: REGISTRY, abi: dnrRegistryAbi, functionName: 'recordingPass', args: [manifestHash] })) as readonly [boolean, bigint]
  return recorded ? passId : null
}
