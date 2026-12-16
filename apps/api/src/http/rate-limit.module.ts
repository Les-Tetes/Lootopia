// Global rate limit of the API (cahier § 8.3): beyond the limit, 429 problem details.
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import type { RateLimit } from '../config/environment';
import type { DynamicModule } from '@nestjs/common';

export const RATE_LIMIT_DETAIL = 'Too many requests: try again later.';

@Module({})
export class RateLimitModule {
  // The counters are kept in memory, per client IP address: enough for a single API instance.
  // A request to an unknown route (404) reaches no handler, so no guard: it is not counted.
  public static forRoot(rateLimit: RateLimit): DynamicModule {
    return {
      module: this,
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ limit: rateLimit.limit, ttl: rateLimit.windowMs }],
          errorMessage: RATE_LIMIT_DETAIL,
          // One counter per client for the whole API: the default key also holds the route, which
          // would give each route its own limit.
          generateKey: (_context, tracker, throttlerName) => `${throttlerName}-${tracker}`,
        }),
      ],
      // A guard provided as APP_GUARD applies to every route of the application.
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    };
  }
}
