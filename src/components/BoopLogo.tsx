import wordmarkUrl from '../assets/boop-wordmark.svg';

interface BoopLogoProps {
  size?: number;
  className?: string;
  color?: string;
  /** Compact circle mark for tight spaces; wordmark uses the brand logo art. */
  variant?: 'mark' | 'wordmark';
}

/** Brand mark / wordmark for BOOP — traced from the provided logo artwork. */
export default function BoopLogo({
  size = 64,
  className,
  color = '#BF3F17',
  variant = 'wordmark',
}: BoopLogoProps) {
  if (variant === 'wordmark') {
    const height = size;
    const width = Math.round(size * (1724 / 640));
    return (
      <img
        src={wordmarkUrl}
        width={width}
        height={height}
        alt="boop"
        className={className}
        draggable={false}
        decoding="async"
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
      <rect width="80" height="80" rx="18" fill="#C6EFEF" />
      <circle cx="40" cy="40" r="24" fill={color} />
      <circle cx="40" cy="40" r="8" fill="#C6EFEF" />
    </svg>
  );
}
