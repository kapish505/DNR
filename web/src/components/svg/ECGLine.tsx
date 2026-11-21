'use client'

import { useId } from 'react'

interface ECGLineProps {
  /** Alive: a heartbeat trace sweeps. Missed: the line goes flat. */
  isAlive: boolean
  className?: string
}

// One heartbeat, 160 units wide, in relative commands so it can be repeated
const BEAT = 'h40 l6 0 l4 -8 l4 8 l6 0 l4 6 l6 -40 l6 64 l6 -30 l10 0 l6 -6 l8 6 h54'
const TRACE = `M0 40 ${BEAT} ${BEAT} ${BEAT} ${BEAT}`

/**
 * Heartbeat monitor. A glowing pulse sweeps a faint trace while the owner is
 * alive; when the heartbeat is missed the trace collapses to a flat grey line.
 */
export function ECGLine({ isAlive, className = '' }: ECGLineProps) {
  const id = useId().replace(/:/g, '')
  return (
    <svg
      viewBox="0 0 640 80"
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={isAlive ? 'Heartbeat: alive' : 'Heartbeat: flatline'}
    >
      <defs>
        <filter id={`glow-${id}`} x="-5%" y="-60%" width="110%" height="220%">
          <feGaussianBlur stdDeviation="2.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g stroke="#E7E1D6" strokeOpacity="0.05" aria-hidden="true">
        {Array.from({ length: 17 }, (_, i) => (
          <line key={i} x1={i * 40} y1="0" x2={i * 40} y2="80" />
        ))}
      </g>

      {isAlive ? (
        <g filter={`url(#glow-${id})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={TRACE} stroke="#E8A33D" strokeOpacity="0.22" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
          <path
            d={TRACE}
            pathLength={1000}
            stroke="#F2C27A"
            strokeWidth="2.4"
            strokeDasharray="170 830"
            vectorEffect="non-scaling-stroke"
            className="animate-[ecg-run_2.6s_linear_infinite]"
          />
        </g>
      ) : (
        // No filter here: a perfectly flat line has a zero-height box and would vanish
        <g>
          <line x1="0" y1="40" x2="640" y2="40" stroke="#8C867C" strokeOpacity="0.18" strokeWidth="7" vectorEffect="non-scaling-stroke" />
          <line x1="0" y1="40" x2="640" y2="40" stroke="#BDB6AA" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </g>
      )}
    </svg>
  )
}
