interface MarkProps {
  className?: string;
}

/** The DNR mark: a headstone with a candle flame above it. */
export function Mark({ className = "" }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M8 29V14a8 8 0 0 1 16 0v15"
        fill="none"
        stroke="#E7E1D6"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M5 29h22" stroke="#E7E1D6" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.5 19.5h5M16 17v7" stroke="#E7E1D6" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
      <path
        d="M16 2.5c1.6 2 2.3 3.4 1.6 4.8a1.8 1.8 0 0 1-3.2 0c-.7-1.4 0-2.8 1.6-4.8z"
        fill="#E8A33D"
        className="origin-bottom animate-flicker"
        style={{ transformOrigin: "16px 8px" }}
      />
    </svg>
  );
}
