// Limit per signed-in user on a kind of write (cahier § 8.3), on top of the global limit per IP address: one
// account cannot fill the image decode queue or grow its consent history without bound, whatever its IP.
import { Inject, Injectable, mixin } from '@nestjs/common';
import { ThrottlerException, ThrottlerStorage } from '@nestjs/throttler';

import { rateLimitKey } from './rate-limit-key';
import { RATE_LIMIT_DETAIL } from './rate-limit.module';

import type { CanActivate, ExecutionContext, Type } from '@nestjs/common';

export interface UserWriteLimit {
  // Name of the kind of write: each one has its own counter.
  name: string;
  limit: number;
  windowMs: number;
}

interface LimitedRequest {
  user?: { id: string };
}

interface HeaderWriter {
  setHeader: (name: string, value: string) => void;
}

/*
Guard of a route reserved to signed-in users (AuthGuard, global, runs first). The counters share the
in-memory storage of the global limit. Beyond the limit: 429 TOO_MANY_REQUESTS with Retry-After, in seconds.
*/
export function UserWriteLimitGuard(writeLimit: UserWriteLimit): Type<CanActivate> {
  @Injectable()
  class LimitGuard implements CanActivate {
    public constructor(@Inject(ThrottlerStorage) private readonly storage: ThrottlerStorage) {}

    public async canActivate(context: ExecutionContext): Promise<boolean> {
      const userId = context.switchToHttp().getRequest<LimitedRequest>().user?.id;
      if (userId === undefined) {
        return true;
      }
      const name = `user-${writeLimit.name}`;
      const record = await this.storage.increment(
        rateLimitKey(name, userId),
        writeLimit.windowMs,
        writeLimit.limit,
        0,
        name,
      );
      if (!record.isBlocked) {
        return true;
      }
      context
        .switchToHttp()
        .getResponse<HeaderWriter>()
        .setHeader('Retry-After', String(Math.max(1, record.timeToBlockExpire)));
      throw new ThrottlerException(RATE_LIMIT_DETAIL);
    }
  }
  return mixin(LimitGuard);
}
