/**
 * Rate Limiting Middleware
 * Redis-based rate limiting for Support module endpoints
 */

import { Elysia } from 'elysia';
import { redis } from '@/cache/redis-client';
import logger from '@/utils/logger';

/**
 * Rate Limit Configuration
 */
export interface RateLimitConfig {
  /**
   * Maximum number of requests allowed
   */
  max: number;

  /**
   * Time window in seconds
   */
  windowSeconds: number;

  /**
   * Key prefix for Redis
   */
  keyPrefix?: string;

  /**
   * Custom key generator (default: uses IP + user ID)
   */
  keyGenerator?: (context: any) => string;

  /**
   * Skip function (e.g., skip for admins)
   */
  skip?: (context: any) => boolean;

  /**
   * Handler for rate limit exceeded
   */
  onLimitExceeded?: (context: any, remaining: number, resetTime: Date) => void;
}

/**
 * Default Rate Limit Configurations
 */
export const RATE_LIMITS = {
  // Ticket creation: 20 per 5 minutes
  CREATE_TICKET: {
    max: 20,
    windowSeconds: 300,
    keyPrefix: 'rl:support:create',
  },

  // List tickets: 100 per minute
  LIST_TICKETS: {
    max: 100,
    windowSeconds: 60,
    keyPrefix: 'rl:support:list',
  },

  // Update operations: 60 per minute
  UPDATE_OPERATIONS: {
    max: 60,
    windowSeconds: 60,
    keyPrefix: 'rl:support:update',
  },

  // Search operations: 30 per minute
  SEARCH: {
    max: 30,
    windowSeconds: 60,
    keyPrefix: 'rl:support:search',
  },

  // File uploads: 10 per 10 minutes
  FILE_UPLOAD: {
    max: 10,
    windowSeconds: 600,
    keyPrefix: 'rl:support:upload',
  },

  // General API: 200 per minute
  GENERAL: {
    max: 200,
    windowSeconds: 60,
    keyPrefix: 'rl:support:general',
  },
} as const;

/**
 * Generate Redis key for rate limiting
 */
function generateKey(context: any, keyPrefix: string): string {
  const userId = context.session?.userId || 'anonymous';
  const ip = context.request?.headers?.get('x-forwarded-for') ||
             context.request?.headers?.get('x-real-ip') ||
             'unknown';

  return `${keyPrefix}:${userId}:${ip}`;
}

/**
 * Rate Limiting Plugin
 */
export function rateLimit(config: RateLimitConfig) {
  return new Elysia()
    .derive(async ({ request, session, set }) => {
      // Check if should skip
      if (config.skip && config.skip({ request, session })) {
        return {};
      }

      // Generate key
      const keyGenerator = config.keyGenerator || ((ctx) => generateKey(ctx, config.keyPrefix || 'rl:support'));
      const key = keyGenerator({ request, session });

      const now = Date.now();
      const windowMs = config.windowSeconds * 1000;
      const windowStart = now - windowMs;

      try {
        // Use Redis sorted set for sliding window
        const multi = redis.multi();

        // Remove old entries
        multi.zremrangebyscore(key, 0, windowStart);

        // Add current request
        multi.zadd(key, now, `${now}-${Math.random()}`);

        // Count requests in window
        multi.zcard(key);

        // Set expiry
        multi.expire(key, config.windowSeconds + 1);

        const results = await multi.exec();

        // Extract count from results
        // results = [[null, removed], [null, added], [null, count], [null, expiry]]
        const count = results?.[2]?.[1] as number || 0;

        const remaining = Math.max(0, config.max - count);
        const resetTime = new Date(now + windowMs);

        // Set rate limit headers
        set.headers = {
          ...set.headers,
          'X-RateLimit-Limit': config.max.toString(),
          'X-RateLimit-Remaining': remaining.toString(),
          'X-RateLimit-Reset': resetTime.toISOString(),
        };

        // Check if limit exceeded
        if (count > config.max) {
          logger.warn('Rate limit exceeded', {
            key,
            count,
            max: config.max,
            window: config.windowSeconds,
          });

          // Call custom handler if provided
          if (config.onLimitExceeded) {
            config.onLimitExceeded({ request, session, set }, remaining, resetTime);
          }

          set.status = 429;
          throw new Error(
            JSON.stringify({
              error: 'Too Many Requests',
              message: `Rate limit exceeded. Try again in ${Math.ceil((resetTime.getTime() - now) / 1000)} seconds.`,
              retryAfter: resetTime.toISOString(),
              limit: config.max,
              window: `${config.windowSeconds}s`,
            })
          );
        }

        return { rateLimitRemaining: remaining };
      } catch (error) {
        // If Redis is down, log error but don't block request
        logger.error('Rate limit check failed', {
          error: error instanceof Error ? error.message : String(error),
          key,
        });

        // In case of Redis failure, allow request but log
        if (error instanceof Error && error.message.startsWith('{')) {
          // This is our custom rate limit error, re-throw it
          throw error;
        }

        // Redis connection error - allow request
        return { rateLimitRemaining: config.max };
      }
    });
}

/**
 * Preset rate limiters
 */
export const rateLimiters = {
  createTicket: () => rateLimit(RATE_LIMITS.CREATE_TICKET),
  listTickets: () => rateLimit(RATE_LIMITS.LIST_TICKETS),
  updateOperations: () => rateLimit(RATE_LIMITS.UPDATE_OPERATIONS),
  search: () => rateLimit(RATE_LIMITS.SEARCH),
  fileUpload: () => rateLimit(RATE_LIMITS.FILE_UPLOAD),
  general: () => rateLimit(RATE_LIMITS.GENERAL),
};

/**
 * Skip rate limiting for admin users
 */
export function skipForAdmins(context: any): boolean {
  const role = context.session?.role;
  return role === 'super_admin' || role === 'admin';
}

/**
 * Custom error handler for rate limit exceeded
 */
export function logRateLimitExceeded(context: any, remaining: number, resetTime: Date): void {
  const userId = context.session?.userId || 'anonymous';
  const ip = context.request?.headers?.get('x-forwarded-for') || 'unknown';

  logger.warn('Rate limit exceeded for user', {
    userId,
    ip,
    remaining,
    resetTime: resetTime.toISOString(),
    endpoint: context.request?.url,
  });

  // Could also:
  // - Send notification to monitoring
  // - Flag user for abuse
  // - Add to blocklist if repeated violations
}
