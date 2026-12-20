import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types.js';
import { fail } from '../utils/response.js';

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

export function rateLimit(options: {
  keyPrefix: string;
  limit: number;
  windowSeconds: number;
}): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const ip =
      c.req.header('cf-connecting-ip') ??
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
      'local';
    const userId = c.get('user')?.id ?? 'anon';
    const key = `${options.keyPrefix}:${ip}:${userId}`;
    const now = Date.now();
    const entry = buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowSeconds * 1000 });
    } else {
      entry.count += 1;
      if (entry.count > options.limit) {
        const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
        c.header('Retry-After', String(retryAfter));
        return fail(c, `Too many requests. Please wait ${retryAfter} seconds and try again.`, 429);
      }
    }

    // Light opportunistic pruning so memory stays bounded inside a Worker isolate
    if (buckets.size > 1000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    return next();
  };
}
