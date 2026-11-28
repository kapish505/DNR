import { toHex, type Hex } from 'viem'
import { scopeMask, type PassRequest, type PrivateRules } from '@/lib/privateRules'

/**
 * Spec 11, in the browser: prove that a pass request fits the private rules. The rules and the
 * salt never leave the device; only the proof does. Noir (noir_js 1.0.0) computes the witness and
 * Barretenberg (bb.js 5.3.0, the same version that generated the on-chain verifier) proves it.
 */
export async function proveRequest(rules: PrivateRules, salt: bigint, commitment: Hex, req: PassRequest): Promise<Hex> {
  const [{ Noir }, { Barretenberg, UltraHonkBackend }, circuit] = await Promise.all([
    import('@noir-lang/noir_js'),
    import('@aztec/bb.js'),
    fetch('/zk/private_rules.json').then((r) => {
      if (!r.ok) throw new Error('The proof circuit could not be loaded')
      return r.json()
    }),
  ])
  const { witness } = await new Noir(circuit).execute({
    scopes: scopeMask(rules.scopes),
    audience: rules.audience,
    purpose: rules.purpose,
    salt: salt.toString(),
    commitment,
    req_scopes: scopeMask(req.scopes),
    req_audience: req.audience,
    req_purpose: req.purpose,
  })
  const api = await Barretenberg.new({ threads: 1 })
  try {
    const proof = await new UltraHonkBackend(circuit.bytecode, api).generateProof(witness, { verifierTarget: 'evm' })
    return toHex(proof.proof)
  } finally {
    await api.destroy()
  }
}
