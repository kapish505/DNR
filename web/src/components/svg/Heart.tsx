interface HeartProps {
  className?: string
  beating?: boolean
}

export function Heart({ className = '', beating = false }: HeartProps) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role="img"
      aria-label="Heart"
    >
      <path
        d="M12 21L10.5 19.7C5.4 15.1 2 12.1 2 8.5C2 5.9 4 4 6.5 4C8.04 4 9.54 4.79 10.5 6.02C11.46 4.79 12.96 4 14.5 4C17 4 19 5.9 19 8.5C19 12.1 15.6 15.1 10.5 19.7L12 21Z"
        fill="currentColor"
      >
        {beating && (
          <animate
            attributeName="opacity"
            values="1;0.7;1"
            dur="1s"
            repeatCount="indefinite"
          />
        )}
      </path>
    </svg>
  )
}
