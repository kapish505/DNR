interface SpeakerProps {
  className?: string
  muted?: boolean
}

export function Speaker({ className = '', muted = false }: SpeakerProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label={muted ? "Muted speaker" : "Speaker"}
    >
      {/* Speaker cone */}
      <path
        d="M11 5L6 9H3V15H6L11 19V5Z"
        fill="currentColor"
      />
      
      {muted ? (
        /* Muted X */
        <>
          <line x1="17" y1="9" x2="21" y2="13" stroke="currentColor" strokeWidth="2" />
          <line x1="21" y1="9" x2="17" y2="13" stroke="currentColor" strokeWidth="2" />
        </>
      ) : (
        /* Sound waves */
        <>
          <path
            d="M15 9C16 10 16 12 15 13"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M18 7C19.5 9 19.5 13 18 15"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}
    </svg>
  )
}
