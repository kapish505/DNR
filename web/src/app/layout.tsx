import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Providers } from './providers'
import { Atmosphere } from '@/components/atmosphere/Atmosphere'
import { EasterEggs } from '@/components/atmosphere/EasterEggs'
import { EmbedDetector } from '@/components/site/EmbedDetector'

// Fonts are self-hosted (latin subset, from Google Fonts, all SIL OFL) so builds
// never depend on fetching fonts.googleapis.com.

// Editorial display serif for headlines (variable)
const display = localFont({
  src: './fonts/cormorant-garamond.woff2',
  weight: '300 700',
  variable: '--font-display',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
})

// Engraved capitals for labels and headstones (variable)
const engraved = localFont({
  src: './fonts/cinzel.woff2',
  weight: '400 900',
  variable: '--font-engraved',
  display: 'swap',
  fallback: ['Georgia', 'serif'],
})

// Body text (variable)
const body = localFont({
  src: './fonts/ibm-plex-sans.woff2',
  weight: '100 700',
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
}

export const viewport: Viewport = {
  themeColor: '#0B0B0D',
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
      </body>
    </html>
  )
}
