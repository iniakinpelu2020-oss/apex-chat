export function ApexLogo({ size = 32, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M32 6C17.64 6 6 16.95 6 30.45c0 5.65 2.04 10.85 5.47 14.99L8 58l13.28-3.44A27.2 27.2 0 0 0 32 54.9c14.36 0 26-10.95 26-24.45S46.36 6 32 6Z"
        fill="var(--accent)"
      />
      <path d="M32 18 45.5 41h-6.6L32 29.3 25.1 41h-6.6L32 18Z" fill="#FFFFFF" />
      <path d="M27.4 36.2h9.2L32 42l-4.6-5.8Z" fill="#D9FDD3" />
    </svg>
  )
}
