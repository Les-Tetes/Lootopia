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
released when the image changes or leaves the page. Nothing is shown while it loads or when it is
refused (404 for a file the user may not see).
*/
export function ProtectedImage({
  fileId,
  alt,
  className,
}: Readonly<ProtectedImageProperties>): JSX.Element | null {
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    const load = async (): Promise<void> => {
      try {
        const blob = await api.requestBlob(`/files/${pathSegment(fileId)}`, controller.signal);
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      } catch {
        // Refused, missing or cancelled: no image.
        setSource(null);
      }
    };
    void load();
    return (): void => {
      controller.abort();
      if (objectUrl !== null) {
        URL.revokeObjectURL(objectUrl);
      }
      setSource(null);
    };
  }, [fileId]);

  return source === null ? null : <img src={source} alt={alt} className={className} />;
}
