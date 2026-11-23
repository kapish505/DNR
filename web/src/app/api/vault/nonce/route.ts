import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { nonceStore } from '@/lib/nonce-store'
import { KvNotConfiguredError } from '@/lib/kv'
import { buildChallenge } from '@/lib/challenge'

const requestSchema = z.object({
  passId: z.string().regex(/^\d+$/, 'passId must be a number'),
  scope: z.string().min(1, 'scope required'),
})

/**
 * POST /api/vault/nonce
 * Generate a fresh nonce for vault access
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { passId, scope } = requestSchema.parse(body)

    const { nonce, issuedAt } = await nonceStore.generate(passId, scope)

    // Build challenge string in unified format
    const challenge = buildChallenge({
      passId,
      scope,
      nonce,
      issuedAt,
    })

    return NextResponse.json({
      nonce,
      issuedAt,
      challenge,
      expiresIn: 120, // seconds
    })
  } catch (error) {
    if (error instanceof KvNotConfiguredError) {
      return NextResponse.json({ error: 'store_not_configured', message: error.message }, { status: 503 })
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'validation_error', details: error.errors },
        { status: 400 }
      )
    }

    console.error('Nonce generation error:', error)
    return NextResponse.json(
      { error: 'internal_error', message: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
