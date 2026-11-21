'use client'

interface SmokeProps {
  className?: string
}

export function Smoke({ className = '' }: SmokeProps) {
  return (
    <svg
      width="40"
      height="60"
      viewBox="0 0 40 60"
      fill="none"
      className={className}
      role="img"
      aria-label="Smoke wisp"
    >
      <path
        d="M 20 50 Q 18 40, 20 30 Q 22 20, 20 10 Q 18 5, 20 0"
        stroke="#666"
        strokeWidth="2"
        fill="none"
        opacity="0.5"
      >
        <animate
          attributeName="opacity"
          from="0.5"
          to="0"
          dur="2s"
          fill="freeze"
        />
        <animate
          attributeName="d"
          from="M 20 50 Q 18 40, 20 30 Q 22 20, 20 10 Q 18 5, 20 0"
          to="M 20 50 Q 16 38, 20 26 Q 24 14, 20 2 Q 16 -5, 20 -10"
          dur="2s"
          fill="freeze"
        />
      </path>
      <path
        d="M 22 55 Q 24 45, 22 35 Q 20 25, 22 15"
        stroke="#555"
        strokeWidth="1.5"
        fill="none"
        opacity="0.3"
      >
        <animate
          attributeName="opacity"
          from="0.3"
          to="0"
          dur="2.5s"
          fill="freeze"
        />
      </path>
    </svg>
  )
}
