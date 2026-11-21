import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Cinzel, IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'
import { Atmosphere } from '@/components/atmosphere/Atmosphere'
import { EasterEggs } from '@/components/atmosphere/EasterEggs'
import { EmbedDetector } from '@/components/site/EmbedDetector'

// Editorial display serif for headlines
const display = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-display',
  display: 'swap',
})

// Engraved capitals for labels and headstones
const engraved = Cinzel({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--font-engraved',
  display: 'swap',
})

const body = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-body',
  display: 'swap',
})

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono',
  display: 'swap',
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
