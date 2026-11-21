interface UserProps {
  className?: string
}

export function User({ className = '' }: UserProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="User"
    >
      <circle cx="12" cy="8" r="4" fill="currentColor" />
      <path
        d="M4 20C4 16 8 14 12 14C16 14 20 16 20 20V22H4V20Z"
        fill="currentColor"
      />
    </svg>
  )
}
