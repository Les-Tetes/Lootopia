// Global rate limit of the API (cahier § 8.3): beyond the limit, 429 problem details.
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { rateLimitKey } from './rate-limit-key';

import type { RateLimit } from '../config/environment';
import type { DynamicModule } from '@nestjs/common';

export const RATE_LIMIT_DETAIL = 'Too many requests: try again later.';

@Module({})
export class RateLimitModule {
  // The counters are kept in memory, per client IP address (hashed): enough for a single API instance. The
  // storage drops a counter once its window is over, at its next sweep (every 60 s).
  // A request to an unknown route (404) reaches no handler, so no guard: it is not counted.
  public static forRoot(rateLimit: RateLimit): DynamicModule {
    return {
      module: this,
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ limit: rateLimit.limit, ttl: rateLimit.windowMs }],
          errorMessage: RATE_LIMIT_DETAIL,
          generateKey: (_context, tracker, throttlerName) => rateLimitKey(throttlerName, tracker),
        }),
      ],
      // A guard provided as APP_GUARD applies to every route of the application.
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    };
  }
}
