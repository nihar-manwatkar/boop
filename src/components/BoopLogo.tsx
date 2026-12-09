interface BoopLogoProps {
  size?: number;
  className?: string;
  color?: string;
}

/** Minimal dog-nose mark — the thing you boop. */
export default function BoopLogo({ size = 64, className, color = 'currentColor' }: BoopLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
      role="img"
    >
      <title>Boop</title>
      {/* Soft rounded nose silhouette */}
      <path
        d="M40 14
           C52 14 64 24 66 38
           C68 50 62 62 40 72
           C18 62 12 50 14 38
           C16 24 28 14 40 14Z"
        fill={color}
      />
      {/* Left nostril */}
      <ellipse cx="31" cy="42" rx="6" ry="8" fill="#f4f7f4" transform="rotate(-12 31 42)" />
      {/* Right nostril */}
      <ellipse cx="49" cy="42" rx="6" ry="8" fill="#f4f7f4" transform="rotate(12 49 42)" />
      {/* Soft highlight */}
      <ellipse cx="34" cy="28" rx="7" ry="4" fill="#ffffff" opacity="0.22" transform="rotate(-28 34 28)" />
    </svg>
  );
}
