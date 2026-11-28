import { NextResponse } from 'next/server'
import { isOn } from '@config/features'

/** Spec 16: the web app manifest, served only while the pwa flag is on */
export function GET() {
  if (!isOn('pwa')) return new NextResponse('Not found', { status: 404 })
  return NextResponse.json(
    {
      name: 'Do Not Resurrect',
      short_name: 'DNR',
      description: 'Decide, while you are alive, whether AI may imitate you after you die.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#0B0B0D',
      theme_color: '#0B0B0D',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    { headers: { 'Content-Type': 'application/manifest+json' } }
  )
}
