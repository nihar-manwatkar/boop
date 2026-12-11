import { useEffect, useState, type ImgHTMLAttributes } from 'react';
import { isDirectPhotoSrc, resolvePhotoUrl } from '../lib/photoStore';

export function useResolvedPhoto(src?: string) {
  const [resolved, setResolved] = useState<string | undefined>(() =>
    src && isDirectPhotoSrc(src) ? src : undefined,
  );

  useEffect(() => {
    let alive = true;
    if (!src) {
      setResolved(undefined);
      return;
    }
    if (isDirectPhotoSrc(src)) {
      setResolved(src);
      return;
    }
    resolvePhotoUrl(src)
      .then((url) => {
        if (alive) setResolved(url || undefined);
      })
      .catch(() => {
        if (alive) setResolved(undefined);
      });
    return () => {
      alive = false;
    };
  }, [src]);

  return resolved;
}

export default function PhotoImg({ src, alt, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const resolved = useResolvedPhoto(typeof src === 'string' ? src : undefined);
  if (!resolved) return null;
  return <img src={resolved} alt={alt} {...props} />;
}
