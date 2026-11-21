interface XProps {
  className?: string
}

export function X({ className = '' }: XProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Close or revoke"
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" fill="none" />
      <line x1="8" y1="8" x2="16" y2="16" stroke="currentColor" strokeWidth="2" />
      <line x1="16" y1="8" x2="8" y2="16" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}
