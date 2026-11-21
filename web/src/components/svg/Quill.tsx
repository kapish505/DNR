interface QuillProps {
  className?: string
}

export function Quill({ className = '' }: QuillProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Quill pen"
    >
      <path
        d="M21 2C21 2 16 4 14 6C12 8 11 10 10 12L8 14L6 16L4 18L3 20L2 22L4 21L6 20L8 18L10 16L12 14C14 13 16 12 18 10C20 8 22 3 22 3L21 2Z"
        fill="currentColor"
      />
      <path d="M10 14L6 18" stroke="#0B0B0D" strokeWidth="1" />
      <circle cx="8" cy="16" r="1" fill="#E8A33D" />
    </svg>
  )
}
