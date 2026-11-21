interface CrystalBallProps {
  className?: string
}

export function CrystalBall({ className = '' }: CrystalBallProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Crystal ball"
    >
      {/* Stand */}
      <path
        d="M8 18 L10 20 L14 20 L16 18"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
      />
      {/* Ball */}
      <circle
        cx="12"
        cy="10"
        r="6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      {/* Shine highlight */}
      <circle cx="10" cy="8" r="2" fill="currentColor" opacity="0.3" />
      {/* Inner swirl */}
      <path
        d="M9 10 Q12 8, 15 10"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.5"
        fill="none"
      />
    </svg>
  )
}
