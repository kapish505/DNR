interface BoltProps {
  className?: string
}

export function Bolt({ className = '' }: BoltProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Lightning bolt"
    >
      <path
        d="M13 2L3 14H11L10 22L20 10H12L13 2Z"
        fill="currentColor"
      />
    </svg>
  )
}
