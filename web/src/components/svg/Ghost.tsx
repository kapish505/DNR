interface GhostProps {
  className?: string
  animated?: boolean
}

export function Ghost({ className = '', animated = false }: GhostProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Ghost"
    >
      <path
        d="M12 2C8 2 5 5 5 9V18L7 16L9 18L11 16L13 18L15 16L17 18L19 16V9C19 5 16 2 12 2Z"
        fill="currentColor"
      >
        {animated && (
          <animate
            attributeName="opacity"
            values="0.6;1;0.6"
            dur="3s"
            repeatCount="indefinite"
          />
        )}
      </path>
      <circle cx="9" cy="9" r="1.5" fill="#0A0F0C" />
      <circle cx="15" cy="9" r="1.5" fill="#0A0F0C" />
      <ellipse cx="12" cy="13" rx="2" ry="1" fill="#0A0F0C" />
    </svg>
  )
}
