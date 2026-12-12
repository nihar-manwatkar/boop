import logoUrl from '../assets/boop-logo.png';

interface BoopLogoProps {
  size?: number;
  className?: string;
  color?: string;
  /** Compact circle mark for tight spaces; wordmark uses the brand logo art. */
  variant?: 'mark' | 'wordmark';
}

/** Brand mark / wordmark for BOOP. */
export default function BoopLogo({
  size = 64,
  className,
  color = '#BF3F17',
  variant = 'wordmark',
}: BoopLogoProps) {
  if (variant === 'wordmark') {
    const height = size;
    const width = Math.round(size * (447 / 176));
    return (
      <img
        src={logoUrl}
        width={width}
        height={height}
        alt="boop"
        className={className}
        draggable={false}
      />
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
      <rect width="80" height="80" rx="18" fill="#C5EFEF" />
      <circle cx="40" cy="40" r="22" fill={color} />
      <circle cx="40" cy="40" r="7" fill="#C5EFEF" />
    </svg>
  );
}
