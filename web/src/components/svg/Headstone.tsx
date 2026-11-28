'use client'

import { useId, useRef } from 'react'

interface HeadstoneProps {
  /** The consent rules, engraved as the epitaph. An empty string is a pause between lines. */
  epitaph: string[]
  className?: string
}

// Geometry (viewBox 260 x 340). The front face is an arch 140 wide; the slab has depth DEPTH,
// drawn as an oblique offset up and to the right, so its side and top read as stone thickness.
const FACE = { left: 50, right: 190, top: 40, bottom: 284 }
const R = (FACE.right - FACE.left) / 2
const CX = (FACE.left + FACE.right) / 2
const DEPTH = { x: 13, y: -9 }
const TEXT = { maxWidth: 108, top: 104, bottom: 254 }

const arch = (dx = 0, dy = 0) =>
  `M${FACE.left + dx} ${FACE.bottom + dy}V${FACE.top + R + dy}A${R} ${R} 0 0 1 ${FACE.right + dx} ${FACE.top + R + dy}V${FACE.bottom + dy}Z`

/** Cinzel sets wide: shrink any line whose estimated width would overrun the face. */
function fitSize(line: string, base: number) {
  const estimated = line.length * base * 0.74
  return estimated > TEXT.maxWidth ? Math.max(7.5, TEXT.maxWidth / (line.length * 0.74)) : base
}

/**
 * A line that would have to shrink below a comfortable size is broken at the space nearest
 * its middle instead, the way a mason would carve it over two lines.
 */
function carve(epitaph: string[]): { text: string; title: boolean }[] {
  const out: { text: string; title: boolean }[] = []
  epitaph.forEach((line, i) => {
    const title = i === 0
    const base = title ? 15 : 11.5
    const floor = title ? 12 : 9.5
    if (line && fitSize(line, base) < floor && line.includes(' ')) {
      const mid = line.length / 2
      let cut = -1
      for (let k = 0; k < line.length; k++) if (line[k] === ' ' && (cut < 0 || Math.abs(k - mid) < Math.abs(cut - mid))) cut = k
      out.push({ text: line.slice(0, cut), title }, { text: line.slice(cut + 1), title })
    } else {
      out.push({ text: line, title })
    }
  })
  return out
}

/**
 * DECEASED state: the consent card becomes a carved headstone with the rules as its epitaph.
 * The slab has real thickness, weathering and lichen, mist drifts at its foot, and it turns
 * a little toward the pointer. Hover the stone and the epitaph warms; the mason's line appears.
 */
export function Headstone({ epitaph, className = '' }: HeadstoneProps) {
  const id = useId().replace(/:/g, '')
  const ref = useRef<SVGSVGElement>(null)
  const lines = epitaph.slice(0, 8)
  const carved = carve(lines).slice(0, 10)

  // Lay the lines out as one block, centred in the text area. Spacers take half a line.
  const heights = carved.map((l) => (l.text === '' ? 8 : l.title ? 22 : 19))
  const total = heights.reduce((a, b) => a + b, 0)
  let y = TEXT.top + Math.max(0, (TEXT.bottom - TEXT.top - total) / 2)
  const placed = carved.map((l, i) => {
    const size = l.title ? fitSize(l.text, 15) : fitSize(l.text, 11.5)
    y += heights[i]
    return { line: l.text, title: l.title, size, y: y - (l.title ? 7 : 5.5) }
  })

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const el = ref.current
    if (!el || e.pointerType !== 'mouse') return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--ry', `${(px * 14).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-py * 8).toFixed(2)}deg`)
  }
  const onLeave = () => {
    ref.current?.style.setProperty('--ry', '0deg')
    ref.current?.style.setProperty('--rx', '0deg')
  }

  return (
    <svg
      ref={ref}
      viewBox="0 0 260 340"
      className={`headstone group ${className}`}
      role="img"
      aria-label={`Headstone: ${lines.filter(Boolean).join(', ')}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <defs>
        {/* face: lit from the upper left */}
        <linearGradient id={`face-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5A5B52" />
          <stop offset="45%" stopColor="#3A3C35" />
          <stop offset="100%" stopColor="#22241F" />
        </linearGradient>
        {/* the slab's side, in shadow */}
        <linearGradient id={`side-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1C1E1A" />
          <stop offset="100%" stopColor="#0E100D" />
        </linearGradient>
        <linearGradient id={`plinth-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3E4039" />
          <stop offset="100%" stopColor="#1E201B" />
        </linearGradient>
        {/* weathered granite: speckle and blotches */}
        <filter id={`weather-${id}`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="11" result="fine" />
          <feColorMatrix in="fine" values="0 0 0 0 0.92  0 0 0 0 0.9  0 0 0 0 0.84  0 0 0 0.22 -0.02" result="speckle" />
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="3" result="coarse" />
          <feColorMatrix in="coarse" values="0 0 0 0 0.05  0 0 0 0 0.06  0 0 0 0 0.05  0 0 0 0.9 -0.35" result="stain" />
          <feMerge>
            <feMergeNode in="stain" />
            <feMergeNode in="speckle" />
          </feMerge>
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id={`soft-${id}`}>
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <radialGradient id={`mist-${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#DDE3D3" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#DDE3D3" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`faceclip-${id}`}>
          <path d={arch()} />
        </clipPath>
      </defs>

      {/* ground and its shadow */}
      <ellipse cx="128" cy="318" rx="118" ry="14" fill="#000" opacity="0.55" />
      <path d="M8 322c30-16 78-22 122-22s92 6 122 22v18H8z" fill="#0F1511" />

      {/* plinth: front, top and side */}
      <path d={`M34 ${FACE.bottom}h172v20H34z`} fill={`url(#plinth-${id})`} />
      <path d={`M34 ${FACE.bottom}l${DEPTH.x} ${DEPTH.y}h172l-${DEPTH.x} ${-DEPTH.y}z`} fill="#4A4C44" />
      <path d={`M206 ${FACE.bottom}l${DEPTH.x} ${DEPTH.y}v20l-${DEPTH.x} ${-DEPTH.y}z`} fill="#141612" />
      <path d={`M34 ${FACE.bottom + 20}h172`} stroke="#000" strokeOpacity="0.5" />

      {/* slab: back silhouette (its thickness), then the side join, then the face */}
      <path d={arch(DEPTH.x, DEPTH.y)} fill={`url(#side-${id})`} />
      <path d={`M${FACE.right} ${FACE.bottom}l${DEPTH.x} ${DEPTH.y}V${FACE.top + R + DEPTH.y}l-${DEPTH.x} ${-DEPTH.y}z`} fill={`url(#side-${id})`} />
      <path d={arch()} fill={`url(#face-${id})`} />
      <path d={arch()} filter={`url(#weather-${id})`} fill="#000" />

      <g clipPath={`url(#faceclip-${id})`}>
        {/* lichen creeping in from the edges */}
        <g filter={`url(#soft-${id})`} fill="#6F7F52" opacity="0.5">
          <circle cx="56" cy="270" r="14" />
          <circle cx="68" cy="282" r="10" />
          <circle cx="52" cy="244" r="7" />
          <circle cx="184" cy="118" r="9" />
          <circle cx="176" cy="96" r="6" />
        </g>
        <g fill="#A9B47E" opacity="0.35">
          <circle cx="58" cy="266" r="2" />
          <circle cx="63" cy="276" r="1.4" />
          <circle cx="181" cy="112" r="1.6" />
        </g>
        {/* a hairline crack from the shoulder */}
        <path d="M168 64l-8 18 5 9-11 22 4 10-7 15" fill="none" stroke="#090A08" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M169 65l-8 18 5 9-11 22 4 10-7 15" fill="none" stroke="#EAE3D2" strokeOpacity="0.12" strokeWidth="0.7" />
      </g>

      {/* bevelled edge: light on the upper left, dark on the lower right */}
      <path d={arch()} fill="none" stroke="#EAE3D2" strokeOpacity="0.28" strokeWidth="1.2" />
      <path
        d={`M${FACE.left + 12} ${FACE.bottom - 6}V${FACE.top + R}A${R - 12} ${R - 12} 0 0 1 ${FACE.right - 12} ${FACE.top + R}V${FACE.bottom - 6}`}
        fill="none"
        stroke="#000"
        strokeOpacity="0.5"
      />
      <path
        d={`M${FACE.left + 13} ${FACE.bottom - 6}V${FACE.top + R}A${R - 13} ${R - 13} 0 0 1 ${FACE.right - 13} ${FACE.top + R}`}
        fill="none"
        stroke="#EAE3D2"
        strokeOpacity="0.08"
      />

      {/* carved cross */}
      <g strokeLinecap="round">
        <g stroke="#0A0B09" strokeWidth="3.2">
          <line x1={CX} y1="58" x2={CX} y2="86" />
          <line x1={CX - 10} y1="67" x2={CX + 10} y2="67" />
        </g>
        <g stroke="#EAE3D2" strokeOpacity="0.32" strokeWidth="1" transform="translate(0.8 1.2)">
          <line x1={CX} y1="58" x2={CX} y2="86" />
          <line x1={CX - 10} y1="67" x2={CX + 10} y2="67" />
        </g>
      </g>

      {/* the epitaph, incised: a dark cut with a lit lower lip. It warms when you come close. */}
      <g fontFamily="var(--font-engraved), Georgia, serif" textAnchor="middle" className="headstone-epitaph">
        {placed.map(({ line, title, size, y: ly }, i) =>
          line === '' ? null : (
            <g key={i} fontSize={size} letterSpacing={title ? 1.4 : 1}>
              <text x={CX} y={ly} dy="0.9" fill="#EAE3D2" fillOpacity="0.16">
                {line}
              </text>
              <text x={CX} y={ly} fill="#070806" fillOpacity="0.92">
                {line}
              </text>
              <text x={CX} y={ly} dy="-0.45" className="headstone-letter" fill="#E6E1CF" fillOpacity="0.9">
                {line}
              </text>
            </g>
          )
        )}
      </g>

      {/* the mason's secret, revealed on hover */}
      <text
        x={CX}
        y={FACE.bottom - 14}
        textAnchor="middle"
        fontFamily="var(--font-display), Georgia, serif"
        fontStyle="italic"
        fontSize="10.5"
        fill="#E8A33D"
        className="opacity-0 transition-opacity duration-500 group-hover:opacity-90"
      >
        asked first, remembered gently
      </text>

      {/* moss and grass at the foot of the plinth */}
      <path
        d="M22 308c6-6 9-2 13-8 4 6 7 0 11 4 4-7 8 0 12-5 3 6 7 1 10 6 5-6 8 0 13-5 4 5 8 0 12 5 4-4 7 1 11-4 5 6 8 0 13 5 3-3 6 1 10-3 4 5 8 1 12 5 4-6 7 0 11-4 4 5 7-1 11 4 3-4 6 0 9-3 4 4 8 0 11 4v10H22z"
        fill="#16211A"
      />
      <g stroke="#2B3A2D" strokeWidth="1.2" strokeLinecap="round">
        <path d="M30 312l-3-10M34 311l1-9M206 312l3-11M211 312l-1-8M120 314l-2-8M124 314l2-9" />
      </g>

      {/* ground mist drifting across the foot of the stone */}
      <g className="headstone-mist" pointerEvents="none">
        <ellipse cx="70" cy="312" rx="90" ry="16" fill={`url(#mist-${id})`} />
        <ellipse cx="200" cy="318" rx="80" ry="13" fill={`url(#mist-${id})`} />
      </g>
    </svg>
  )
}
