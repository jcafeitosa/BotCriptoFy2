/**
 * Rate Limiting Middleware
 * Simple counter-based rate limiting for Support module endpoints
 */

import { Elysia } from 'elysia';
import { get as redisGet, set as redisSet } from '@/utils/redis';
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
   * Skip rate limiting for certain requests
   */
  skip?: (context: any) => boolean;
}

/**
 * Pre-configured rate limits for Support module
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

  // Search: 30 per minute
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
  const userId = context.userId || 'anonymous';
  const ip = context.request?.headers?.get('x-forwarded-for') ||
             context.request?.headers?.get('x-real-ip') ||
             'unknown';

  return `${keyPrefix}:${userId}:${ip}`;
}

/**
 * Simple counter-based rate limiting
 */
export function rateLimit(config: RateLimitConfig) {
  return new Elysia()
    .derive(async (context) => {
      // Check if should skip
      if (config.skip && config.skip(context)) {
        return {};
      }

      // Generate key
      const keyGenerator = config.keyGenerator || ((ctx) => generateKey(ctx, config.keyPrefix || 'rl:support'));
      const key = keyGenerator(context);

      try {
        // Get current count
        const countStr = await redisGet(key);
        const count = countStr ? parseInt(countStr, 10) : 0;

        // Check if limit exceeded
        if (count >= config.max) {
          const resetTime = Math.ceil(Date.now() / 1000) + config.windowSeconds;

          context.set.status = 429;
          Object.assign(context.set.headers, {
            'X-RateLimit-Limit': config.max.toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': resetTime.toString(),
            'Retry-After': config.windowSeconds.toString(),
          });

          throw new Error('Rate limit exceeded. Please try again later.');
        }

        // Increment counter
        let newCount: number;
        if (count === 0) {
          // First request in window - set with expiry
          await redisSet(key, '1', config.windowSeconds);
          newCount = 1;
        } else {
          // Increment existing counter
          newCount = count + 1;
          await redisSet(key, newCount.toString(), config.windowSeconds);
        }

        const remaining = Math.max(0, config.max - newCount);
        const resetTime = Math.ceil(Date.now() / 1000) + config.windowSeconds;

        // Set rate limit headers
        Object.assign(context.set.headers, {
          'X-RateLimit-Limit': config.max.toString(),
          'X-RateLimit-Remaining': remaining.toString(),
          'X-RateLimit-Reset': resetTime.toString(),
        });

        return {};
      } catch (error) {
        // If rate limiting fails (e.g., Redis down), log but allow request
        logger.error('Rate limiting error', {
          error: error instanceof Error ? error.message : String(error),
          key,
        });

        // Graceful degradation - allow request if rate limiting fails
        return {};
      }
    });
}

/**
 * Pre-configured rate limiters for common operations
 */
export const rateLimiters = {
  /**
   * Rate limit for ticket creation
   */
  createTicket: () => rateLimit(RATE_LIMITS.CREATE_TICKET),

  /**
   * Rate limit for listing tickets
   */
  listTickets: () => rateLimit(RATE_LIMITS.LIST_TICKETS),

  /**
   * Rate limit for update operations
   */
  updateOperations: () => rateLimit(RATE_LIMITS.UPDATE_OPERATIONS),

  /**
   * Rate limit for search operations
   */
  search: () => rateLimit(RATE_LIMITS.SEARCH),

  /**
   * Rate limit for file uploads
   */
  fileUpload: () => rateLimit(RATE_LIMITS.FILE_UPLOAD),

  /**
   * General rate limit
   */
  general: () => rateLimit(RATE_LIMITS.GENERAL),

  /**
   * Custom rate limit with admin skip
   */
  withAdminSkip: (config: Omit<RateLimitConfig, 'skip'>) =>
    rateLimit({
      ...config,
      skip: (context) => {
        // Skip rate limiting for admins
        return context.userRole === 'admin' || context.userRole === 'owner';
      },
    }),
};
