import { useEffect, useState } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { fetchFile } from "@/lib/download";
import { cn } from "@/lib/utils";

interface Props {
  /** Authenticated API path. */
  url: string;
  alt: string;
  className?: string;
}

/**
 * Image served by an authenticated endpoint. It goes through axios so the
 * session cookies and the token refresh apply, which a plain <img src> skips.
 */
export function ProtectedImage({ url, alt, className }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    setSrc(null);
    setFailed(false);
    fetchFile(url, "imagen")
      .then(({ blob }) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (failed) {
    return (
      <div
        className={cn(
          "grid place-items-center bg-surface-2 p-4 text-center text-sm text-muted",
          className,
        )}
      >
        No se pudo cargar la imagen.
      </div>
    );
  }
  if (!src) return <Skeleton className={className} />;
  return <img src={src} alt={alt} className={className} />;
}
