// Security headers (cahier § 8.3, OWASP A02), applied by configure-app.ts.
import helmet from 'helmet';

import type { Environment } from '../config/environment';
import type { IncomingMessage, ServerResponse } from 'node:http';

type Middleware = (
  request: IncomingMessage,
  response: ServerResponse,
  next: (error?: unknown) => void,
) => void;

// Geolocation for the application's own origin only; Helmet does not set this header.
export const PERMISSIONS_POLICY = 'geolocation=(self)';

// Helmet's defaults (HSTS, nosniff, Referrer-Policy: no-referrer...), with a CSP that allows
// no external origin except the map tiles. Swagger UI (development only) needs inline styles: they are allowed only
// when it is served.
export function createSecurityHeaders(environment: Environment): Middleware {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        // blob: for the images of GET /files/{id}, fetched with the access token and shown from an object URL.
        'img-src': ["'self'", 'data:', 'blob:', environment.mapTileOrigin],
        // The service worker fetches the tiles to cache them (cahier § 8.8).
        'connect-src': ["'self'", environment.mapTileOrigin],
        'font-src': ["'self'", 'data:'],
        'style-src': environment.isApiDocumentationServed
          ? ["'self'", "'unsafe-inline'"]
          : ["'self'"],
        // Swagger UI is served over http://localhost in development: its files must not be upgraded.
        'upgrade-insecure-requests': environment.isApiDocumentationServed ? null : [],
      },
    },
  });
}

export const setPermissionsPolicy: Middleware = (_request, response, next) => {
  response.setHeader('Permissions-Policy', PERMISSIONS_POLICY);
  next();
};
