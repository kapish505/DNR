interface SkullProps {
  className?: string
}

export function Skull({ className = '' }: SkullProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Skull"
    >
      <path
        d="M12 2C7.5 2 4 5.5 4 9.5C4 11.5 4.5 13 5.5 14.5L6 16H8V18H10V20H14V18H16V16H18L18.5 14.5C19.5 13 20 11.5 20 9.5C20 5.5 16.5 2 12 2Z"
        fill="currentColor"
      />
      <circle cx="9" cy="10" r="1.5" fill="#0A0F0C" />
      <circle cx="15" cy="10" r="1.5" fill="#0A0F0C" />
      <rect x="11" y="12" width="2" height="2" fill="#0A0F0C" />
      <path d="M8 15 L10 15 M14 15 L16 15" stroke="#0A0F0C" strokeWidth="1" />
    </svg>
  )
}
