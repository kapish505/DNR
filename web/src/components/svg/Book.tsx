interface BookProps {
  className?: string
}

export function Book({ className = '' }: BookProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Book"
    >
      <path
        d="M6 2C5 2 4 3 4 4V20C4 21 5 22 6 22H18V2H6Z"
        fill="currentColor"
      />
      <path
        d="M6 2V22"
        stroke="#0A0F0C"
        strokeWidth="1"
      />
      <line x1="8" y1="6" x2="16" y2="6" stroke="#0A0F0C" strokeWidth="1" />
      <line x1="8" y1="9" x2="16" y2="9" stroke="#0A0F0C" strokeWidth="1" />
      <line x1="8" y1="12" x2="16" y2="12" stroke="#0A0F0C" strokeWidth="1" />
    </svg>
  )
}
