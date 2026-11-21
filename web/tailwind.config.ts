import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'

/**
 * "A parish death register by candlelight" (see .kiro/steering/ui-theme.md).
 * Stone, bone and one accent: candle amber, used for the flame and one phrase per screen.
 */
const config: Config = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    container: { center: true, padding: '1.25rem', screens: { '2xl': '1280px' } },
    extend: {
      colors: {
        stone: '#0B0B0D',
        bone: '#E7E1D6',
        amber: '#E8A33D',
        ash: {
          50: '#F3EFE8',
          200: '#BDB6AA',
          400: '#8C867C',
          600: '#4A4640',
          800: '#1F1D1A',
          900: '#141312',
        },
        graveyard: {
          bg: '#0B0B0D',
          surface: '#141312',
          text: '#E7E1D6',
          muted: 'rgba(231, 225, 214, 0.62)',
          border: '#2A2723',
          accent: '#E8A33D',
        },
        // shadcn tokens, mapped to the palette in globals.css
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'Georgia', 'serif'],
        serif: ['var(--font-engraved)', 'Georgia', 'serif'],
        engraved: ['var(--font-engraved)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // Display serif sizes for headlines only (Cormorant runs small, so these sit a step above the usual scale)
        'display-xl': ['clamp(2.75rem, 6vw, 5rem)', { lineHeight: '1.02', letterSpacing: '-0.02em' }],
        'display-lg': ['clamp(2.25rem, 4.5vw, 3.75rem)', { lineHeight: '1.05', letterSpacing: '-0.015em' }],
        'display-md': ['clamp(1.75rem, 3vw, 2.5rem)', { lineHeight: '1.1', letterSpacing: '-0.01em' }],
      },
      // One easing curve for every transition and entrance
      transitionTimingFunction: { quiet: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      keyframes: {
        flicker: {
          '0%, 100%': { opacity: '1', transform: 'scaleY(1) skewX(0deg)' },
          '20%': { opacity: '0.92', transform: 'scaleY(0.96) skewX(1.5deg)' },
          '40%': { opacity: '1', transform: 'scaleY(1.04) skewX(-1deg)' },
          '62%': { opacity: '0.88', transform: 'scaleY(0.97) skewX(1deg)' },
          '80%': { opacity: '0.97', transform: 'scaleY(1.02) skewX(-1.5deg)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Persona text appearing like ink on paper (a state: the séance is speaking)
        ink: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'ecg-run': {
          '0%': { strokeDashoffset: '1000' },
          '100%': { strokeDashoffset: '0' },
        },
        'fade-to-ash': {
          '0%': { opacity: '1', filter: 'blur(0px)' },
          '100%': { opacity: '0.25', filter: 'blur(1.5px)', color: '#8C867C' },
        },
        'smoke-rise': {
          '0%': { opacity: '0.6', transform: 'translateY(0) scaleX(1)' },
          '100%': { opacity: '0', transform: 'translateY(-28px) scaleX(1.8)' },
        },
        'bat-fly': {
          '0%': { transform: 'translate3d(-10vw, 30vh, 0) scale(0.6)' },
          '50%': { transform: 'translate3d(50vw, 12vh, 0) scale(1)' },
          '100%': { transform: 'translate3d(110vw, 26vh, 0) scale(0.7)' },
        },
        'wing-flap': {
          '0%, 100%': { transform: 'scaleY(1)' },
          '50%': { transform: 'scaleY(0.35)' },
        },
        tremble: {
          '0%, 100%': { transform: 'translateX(0) rotate(0)' },
          '25%': { transform: 'translateX(-1px) rotate(-0.4deg)' },
          '75%': { transform: 'translateX(1px) rotate(0.4deg)' },
        },
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
      animation: {
        flicker: 'flicker 2.8s ease-in-out infinite',
        float: 'float 7s ease-in-out infinite',
        rise: 'rise 450ms cubic-bezier(0.22, 1, 0.36, 1) both',
        ink: 'ink 600ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-to-ash': 'fade-to-ash 2s ease-out forwards',
        'smoke-rise': 'smoke-rise 2.2s ease-out forwards',
        'bat-fly': 'bat-fly 7s cubic-bezier(0.45, 0, 0.55, 1) forwards',
        'wing-flap': 'wing-flap 0.22s ease-in-out infinite',
        tremble: 'tremble 0.18s linear 6',
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [animate],
}

export default config
