import { useId } from 'react'

interface HeadstoneProps {
  /** The consent rules, engraved as the epitaph */
  epitaph: string[]
  className?: string
}

/**
 * DECEASED state: the consent card becomes an engraved headstone with the rules
 * as its epitaph. Hover the stone for the line the mason added.
 */
export function Headstone({ epitaph, className = '' }: HeadstoneProps) {
  const id = useId().replace(/:/g, '')
  const lines = epitaph.slice(0, 8)
  return (
    <svg
      viewBox="0 0 220 300"
      className={`group ${className}`}
      role="img"
      aria-label={`Headstone: ${lines.join(', ')}`}
    >
      <defs>
        <linearGradient id={`granite-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3B3732" />
          <stop offset="55%" stopColor="#26231F" />
          <stop offset="100%" stopColor="#171513" />
        </linearGradient>
        <filter id={`speckle-${id}`}>
          <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="7" />
          <feColorMatrix values="0 0 0 0 0.9  0 0 0 0 0.88  0 0 0 0 0.84  0 0 0 0.16 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <radialGradient id={`moon-${id}`} cx="30%" cy="10%" r="80%">
          <stop offset="0%" stopColor="#E7E1D6" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#E7E1D6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* ground shadow */}
      <ellipse cx="110" cy="284" rx="96" ry="10" fill="#000" opacity="0.6" />

      {/* stone */}
      <path id={`stone-${id}`} d="M34 282V92c0-46 34-74 76-74s76 28 76 74v190z" fill={`url(#granite-${id})`} />
      <path d="M34 282V92c0-46 34-74 76-74s76 28 76 74v190z" filter={`url(#speckle-${id})`} />
      <path d="M34 282V92c0-46 34-74 76-74s76 28 76 74v190z" fill={`url(#moon-${id})`} />
      <path
        d="M34 282V92c0-46 34-74 76-74s76 28 76 74v190"
        fill="none"
        stroke="#E7E1D6"
        strokeOpacity="0.38"
        strokeWidth="1.2"
      />
      {/* inner bevel */}
      <path
        d="M48 270V96c0-37 27-60 62-60s62 23 62 60v174"
        fill="none"
        stroke="#000"
        strokeOpacity="0.55"
        strokeWidth="1"
      />

      {/* cross */}
      <g stroke="#E7E1D6" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round">
        <line x1="110" y1="52" x2="110" y2="74" />
        <line x1="101" y1="60" x2="119" y2="60" />
      </g>

      {/* engraved epitaph: dark cut with a light lower edge */}
      <g fontFamily="var(--font-engraved), Georgia, serif" textAnchor="middle" letterSpacing="1.2">
        {lines.map((line, i) => (
          <g key={i}>
            <text x="110" y={104 + i * 20} fontSize={i === 0 ? 13 : 10.5} fill="#E7E1D6" fillOpacity="0.16" dy="0.8">
              {line}
            </text>
            <text x="110" y={104 + i * 20} fontSize={i === 0 ? 13 : 10.5} fill="#050505" fillOpacity="0.9">
              {line}
            </text>
            <text x="110" y={104 + i * 20} fontSize={i === 0 ? 13 : 10.5} fill="#CFC8BB" fillOpacity="0.82" dy="-0.4">
              {line}
            </text>
          </g>
        ))}
      </g>

      {/* the mason's secret, revealed on hover */}
      <text
        x="110"
        y="262"
        textAnchor="middle"
        fontFamily="var(--font-display), Georgia, serif"
        fontSize="10"
        fill="#E8A33D"
        className="opacity-0 transition-opacity duration-300 group-hover:opacity-90"
      >
        asked first, remembered gently
      </text>

      {/* moss and grass at the base */}
      <path
        d="M24 284c8-6 12-1 18-7 5 6 9-1 14 4 6-6 10 1 16-5 4 5 9 2 14 6 6-5 10 0 16-5 5 5 10 0 16 5 5-4 9 1 14-4 6 6 10 0 16 6 4-3 8 1 12-1v4H24z"
        fill="#141312"
      />
    </svg>
  )
}
