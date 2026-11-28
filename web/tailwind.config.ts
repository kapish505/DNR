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
        // Churchyard at night: yew-black ground, moss on stone, lichen, bone, one candle
        stone: '#0A0F0C',
        bone: '#EAE3D2',
        amber: '#E8A33D',
        ash: {
          50: '#F4EFE2',
          200: '#C4C9B8',
          400: '#93A58F',
          600: '#3C4A41',
          800: '#1A241E',
          900: '#121A15',
        },
        graveyard: {
          bg: '#0A0F0C',
          surface: '#121A15',
          text: '#EAE3D2',
          muted: '#93A58F',
          border: '#25322A',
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
        serif: ['var(--font-display)', 'Georgia', 'serif'],
        engraved: ['var(--font-engraved)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        // Display serif sizes for headlines only (Cormorant runs small, so these sit a step above the usual scale)
        // IM Fell runs small on the body and wants room: these sit larger than a modern serif would
        'display-xl': ['clamp(3rem, 6.5vw, 6rem)', { lineHeight: '1', letterSpacing: '-0.015em' }],
        'display-lg': ['clamp(2.5rem, 5vw, 4.5rem)', { lineHeight: '1.02', letterSpacing: '-0.01em' }],
        'display-md': ['clamp(2rem, 3.4vw, 3rem)', { lineHeight: '1.06', letterSpacing: '-0.005em' }],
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
