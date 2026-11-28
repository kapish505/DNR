'use client'

import { useId } from 'react'

interface CountdownRingProps {
  /** 0 to 1: how much of the heartbeat interval has elapsed */
  progress: number
  className?: string
}

/**
 * Clock-face ring for the heartbeat interval. Amber while there is time left;
 * at 100% it turns ash and reads "missed".
 */
export function CountdownRing({ progress, className = '' }: CountdownRingProps) {
  const id = useId().replace(/:/g, '')
  const p = Math.max(0, Math.min(1, progress))
  const missed = p >= 1
  const r = 40
  const c = 2 * Math.PI * r

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      role="img"
      aria-label={missed ? 'Heartbeat missed' : `${Math.round(p * 100)}% of the heartbeat interval elapsed`}
    >
      <defs>
        <filter id={`ring-glow-${id}`}>
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {Array.from({ length: 60 }, (_, i) => {
        const a = (i / 60) * Math.PI * 2
        const long = i % 5 === 0
        return (
          <line
            key={i}
            x1={(50 + Math.sin(a) * 47).toFixed(3)}
            y1={(50 - Math.cos(a) * 47).toFixed(3)}
            x2={(50 + Math.sin(a) * (long ? 43 : 45)).toFixed(3)}
            y2={(50 - Math.cos(a) * (long ? 43 : 45)).toFixed(3)}
            stroke="#EAE3D2"
            strokeOpacity={long ? 0.3 : 0.12}
            strokeWidth={long ? 1 : 0.6}
          />
        )
      })}
      <circle cx="50" cy="50" r={r} fill="none" stroke="#EAE3D2" strokeOpacity="0.08" strokeWidth="3" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke={missed ? '#93A58F' : '#E8A33D'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - p)}
        transform="rotate(-90 50 50)"
        filter={missed ? undefined : `url(#ring-glow-${id})`}
        style={{ transition: 'stroke-dashoffset 0.8s ease, stroke 0.6s ease' }}
      />
      <text
        x="50"
        y="48"
        textAnchor="middle"
        fill={missed ? '#93A58F' : '#EAE3D2'}
        fontFamily="var(--font-display), Georgia, serif"
        fontSize="18"
        fontWeight="600"
      >
        {missed ? 'missed' : `${Math.round(p * 100)}%`}
      </text>
      <text
        x="50"
        y="62"
        textAnchor="middle"
        fill="#93A58F"
        fontFamily="var(--font-engraved), Georgia, serif"
        fontSize="5.5"
        letterSpacing="1.5"
      >
        {missed ? 'NO BEAT' : 'ELAPSED'}
      </text>
    </svg>
  )
}
