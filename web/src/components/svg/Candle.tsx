'use client'

import { useId } from 'react'

interface CandleProps {
  /** Lit = a living pass or attestation. Unlit = revoked, expired or not yet given. */
  lit: boolean
  /** 0 to 1: how much of the pass lifetime remains. The flame shortens toward expiry. */
  flameHeight?: number
  className?: string
}

/**
 * A wax candle whose flame signals state: lit, burning down, or snuffed (with smoke).
 */
export function Candle({ lit, flameHeight = 1, className = '' }: CandleProps) {
  const id = useId().replace(/:/g, '')
  const h = Math.max(0.35, Math.min(1, flameHeight))

  return (
    <svg
      viewBox="0 0 60 120"
      className={className}
      role="img"
      aria-label={lit ? 'Lit candle' : 'Snuffed candle'}
    >
      <defs>
        <radialGradient id={`halo-${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#E8A33D" stopOpacity="0.55" />
          <stop offset="60%" stopColor="#E8A33D" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#E8A33D" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`wax-${id}`} x1="0" x2="1">
          <stop offset="0%" stopColor="#C4C9B8" />
          <stop offset="45%" stopColor="#F3EFE8" />
          <stop offset="100%" stopColor="#A79F92" />
        </linearGradient>
        <linearGradient id={`flame-${id}`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#F3EFE8" />
          <stop offset="35%" stopColor="#F2C27A" />
          <stop offset="100%" stopColor="#E8A33D" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {lit && <circle cx="30" cy="34" r="30" fill={`url(#halo-${id})`} />}

      {/* Wax with drips */}
      <path
        d="M18 52c0-2 3-3 12-3s12 1 12 3v58c0 3-5 5-12 5s-12-2-12-5V52z"
        fill={`url(#wax-${id})`}
      />
      <path d="M22 51c0 6 2 9 2 13 0 2-2 2-2 0V51zM37 51c0 9-2 12-2 17 0 3 3 3 3 0 0-5 1-9 1-17h-2z" fill="#F3EFE8" opacity="0.85" />
      <ellipse cx="30" cy="51" rx="12" ry="3" fill="#D8D1C4" />

      {/* Wick */}
      <path d="M30 51c0-4 1-6 0-9" stroke="#16201A" strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {lit ? (
        <g style={{ transformOrigin: '30px 42px', transform: `scaleY(${h})` }}>
          <g className="origin-bottom animate-flicker" style={{ transformOrigin: '30px 42px' }}>
            <path
              d="M30 14c5 9 9 14 9 20a9 9 0 0 1-18 0c0-6 4-11 9-20z"
              fill={`url(#flame-${id})`}
            />
            <path d="M30 26c2.4 4 4 6.4 4 9a4 4 0 0 1-8 0c0-2.6 1.6-5 4-9z" fill="#F3EFE8" opacity="0.9" />
          </g>
        </g>
      ) : (
        <g aria-hidden="true">
          <path
            d="M30 40c-3-4 3-7 0-11s3-7 0-11"
            stroke="#93A58F"
            strokeWidth="1.4"
            fill="none"
            strokeLinecap="round"
            className="animate-smoke-rise"
            style={{ transformOrigin: '30px 40px' }}
          />
          <circle cx="30" cy="42" r="1.4" fill="#3C4A41" />
        </g>
      )}
    </svg>
  )
}
