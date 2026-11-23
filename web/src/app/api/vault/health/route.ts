import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'vaultgate',
    timestamp: Date.now(),
    version: '0.1.0',
  })
}
