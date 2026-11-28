import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Providers } from './providers'
import { Atmosphere } from '@/components/atmosphere/Atmosphere'
import { EasterEggs } from '@/components/atmosphere/EasterEggs'
import { EmbedDetector } from '@/components/site/EmbedDetector'
import { GhostGuide } from '@/components/site/GhostGuide'
import { ServiceWorker } from '@/components/site/ServiceWorker'
import { isOn } from '@config/features'

// Fonts are self-hosted (latin subset, from Google Fonts, all SIL OFL) so builds
// never depend on fetching fonts.googleapis.com.

// Headlines: IM Fell English, a revival of the Fell types cut in the 1670s,
// the letterpress of parish registers and the books they were kept beside
const display = localFont({
  src: [
    { path: './fonts/im-fell-english.woff2', weight: '400', style: 'normal' },
    { path: './fonts/im-fell-english-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-display',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
})

// Inscriptions inside the headstone and countdown SVGs only (variable)
const engraved = localFont({
  src: './fonts/cinzel.woff2',
  weight: '400 900',
  variable: '--font-engraved',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
})

// Interface and body text: Hanken Grotesk (variable)
const body = localFont({
  src: './fonts/hanken-grotesk.woff2',
  weight: '300 700',
  variable: '--font-body',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
})

const mono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-500.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'monospace'],
})

export const metadata: Metadata = {
  title: 'Do Not Resurrect: consent for AI after death',
  description:
    'Decide while you live whether AI may recreate you. When you die, your heirs hold the keys, and anyone they trust can be told to stop.',
  keywords: ['AI consent', 'digital afterlife', 'griefbots', 'deadbots', 'MCP', 'Ethereum'],
  // Spec 16: installable only while the pwa flag is on
  ...(isOn('pwa')
    ? { manifest: '/manifest.webmanifest', appleWebApp: { capable: true, title: 'DNR', statusBarStyle: 'black-translucent' as const } }
    : {}),
}

export const viewport: Viewport = {
  themeColor: '#0A0F0C',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${engraved.variable} ${body.variable} ${mono.variable}`}
    >
      <body>
        <EmbedDetector />
        <Atmosphere />
        <Providers>{children}</Providers>
        <EasterEggs />
        <GhostGuide />
        <ServiceWorker />
      </body>
    </html>
  )
}
