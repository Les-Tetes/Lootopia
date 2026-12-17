import { useEffect, useState } from 'react';

import { api } from '@/lib/api';
import { pathSegment } from '@/lib/api-client';

import type { JSX } from 'react';

export interface ProtectedImageProperties {
  /**
  Id of the stored file (`GET /api/v1/files/{id}`).
  */
  fileId: string;
  alt: string;
  className?: string;
}

/**
Shows an image served by `GET /files/{id}`, a route that needs a session: an `<img src>` cannot send
the `Authorization` header, so the image is fetched with the access token and shown from an object URL,
released when the image changes or leaves the page. refused (404 for a file the user may not see).
While it loads, a placeholder of the same class keeps the room (no layout jump); when it fails, a short
message replaces it.
*/
export function ProtectedImage({
  fileId,
  alt,
  className,
}: Readonly<ProtectedImageProperties>): JSX.Element {
  const [source, setSource] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    const load = async (): Promise<void> => {
      try {
        const blob = await api.requestBlob(`/files/${pathSegment(fileId)}`, controller.signal);
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      } catch {
        // Refused or missing (a cancelled load is a change of file, not a failure).
        setHasFailed(!controller.signal.aborted);
      }
    };
    void load();
    return (): void => {
      controller.abort();
      if (objectUrl !== null) {
        URL.revokeObjectURL(objectUrl);
      }
      setSource(null);
      setHasFailed(false);
    };
  }, [fileId]);

  if (source !== null) {
    return <img src={source} alt={alt} className={className} />;
  }
  if (hasFailed) {
    return (
      <p role="img" aria-label={`${alt} : image indisponible`} className={className}>
        Image indisponible
      </p>
    );
  }
  return <div aria-busy="true" className={`animate-pulse bg-muted ${className ?? ''}`} />;
}
