import { NextRequest, NextResponse } from 'next/server'
import { bundleHash, isBundle, verifyBundle } from '@/lib/pq'
import { getJson, putJson, VaultNotConfiguredError } from '@/lib/vaultStore'

/**
 * Spec 15: post-quantum consent bundles, stored by their hash. A bundle only means something once
 * the token's owner anchors that hash on EAS, so storing is open, but only bundles whose ML-DSA
 * signature verifies are accepted, and nothing is ever overwritten with different content.
 */

const path = (hash: string) => `pq/${hash.toLowerCase()}.json`
const HASH = /^0x[0-9a-fA-F]{64}$/

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const bundle = body?.bundle
    if (!isBundle(bundle)) return NextResponse.json({ error: 'invalid_bundle', message: 'Not a DNR post-quantum consent bundle' }, { status: 400 })
    if (JSON.stringify(bundle).length > 20_000) return NextResponse.json({ error: 'invalid_bundle', message: 'Bundle too large' }, { status: 413 })
    if (!verifyBundle(bundle).signatureValid)
      return NextResponse.json({ error: 'invalid_signature', message: 'The ML-DSA signature does not verify' }, { status: 400 })
    const hash = bundleHash(bundle)
    const indexCid = await putJson(path(hash), bundle, { tokenId: bundle.document.tokenId, key: 'pq', hash })
    return NextResponse.json({ hash, indexCid })
  } catch (error) {
    if (error instanceof VaultNotConfiguredError) return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    console.error('PQ bundle store failed:', error)
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  const hash = req.nextUrl.searchParams.get('hash') ?? ''
  if (!HASH.test(hash)) return NextResponse.json({ error: 'invalid_hash' }, { status: 400 })
  try {
    // Spec 12: with the token id, a wiped cache falls back to the bundle pinned on IPFS
    const tokenId = req.nextUrl.searchParams.get('tokenId') ?? ''
    const bundle = await getJson(path(hash), /^\d+$/.test(tokenId) ? { tokenId, key: 'pq', hash } : undefined)
    if (!bundle) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    return NextResponse.json({ bundle }, { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } })
  } catch (error) {
    if (error instanceof VaultNotConfiguredError) return NextResponse.json({ error: 'vault_not_configured', message: error.message }, { status: 503 })
    return NextResponse.json({ error: 'internal_error' }, { status: 500 })
  }
}
