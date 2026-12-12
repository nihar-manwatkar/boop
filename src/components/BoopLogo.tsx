interface BoopLogoProps {
  size?: number;
  className?: string;
  color?: string;
  /** Compact circle mark for tight spaces; wordmark uses the brand logo art. */
  variant?: 'mark' | 'wordmark';
}

/** Crisp inline-SVG brand mark / wordmark for BOOP. */
export default function BoopLogo({
  size = 64,
  className,
  color = '#BF3F17',
  variant = 'wordmark',
}: BoopLogoProps) {
  if (variant === 'wordmark') {
    const height = size;
    const width = Math.round(size * (340 / 110));
    const maskId = `boop-eyes-${size}-${color.replace('#', '')}`;
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 340 110"
        className={className}
        role="img"
        aria-label="boop"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <rect width="340" height="110" fill="#fff" />
            <circle cx="58" cy="52" r="12" fill="#000" />
            <circle cx="132" cy="52" r="12" fill="#000" />
            <circle cx="206" cy="52" r="12" fill="#000" />
            <circle cx="280" cy="52" r="12" fill="#000" />
          </mask>
        </defs>
        <g fill={color} mask={`url(#${maskId})`}>
          <rect x="8" y="6" width="30" height="96" rx="11" />
          <circle cx="58" cy="52" r="44" />
          <circle cx="132" cy="52" r="44" />
          <circle cx="206" cy="52" r="44" />
          <circle cx="280" cy="52" r="44" />
          <rect x="302" y="6" width="30" height="96" rx="11" />
        </g>
      </svg>
    );
  }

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
      <rect width="80" height="80" rx="18" fill="#C6EFEF" />
      <circle cx="40" cy="40" r="24" fill={color} />
      <circle cx="40" cy="40" r="8" fill="#C6EFEF" />
    </svg>
  );
}
