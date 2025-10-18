/**
 * Enhanced Rate Limiting Middleware
 * Advanced Elysia middleware with security, performance, and multi-tenancy support
 */

import { Elysia } from 'elysia';
import { enhancedRateLimitService } from '../services/enhanced-rate-limit.service';
import type { RateLimitKey } from '../types/rate-limit.types';
import { RateLimitRule } from '../types/rate-limit.types';

/**
 * Extract client IP from request with enhanced security
 */
function getClientIP(request: Request): string {
  // Check for trusted proxy headers first
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    // Take the first IP from the chain (original client)
    const firstIP = forwarded.split(',')[0].trim();
    if (firstIP && firstIP !== 'unknown') {
      return firstIP;
    }
  }

  const realIP = request.headers.get('x-real-ip');
  if (realIP && realIP !== 'unknown') {
    return realIP.trim();
  }

  const cfConnectingIP = request.headers.get('cf-connecting-ip');
  if (cfConnectingIP && cfConnectingIP !== 'unknown') {
    return cfConnectingIP.trim();
  }

  // Fallback to connection IP (if available)
  const connectionIP = request.headers.get('x-connection-ip');
  if (connectionIP && connectionIP !== 'unknown') {
    return connectionIP.trim();
  }

  return 'unknown';
}

/**
 * Extract user agent for fingerprinting
 */
function getUserAgent(request: Request): string {
  return request.headers.get('user-agent') || 'unknown';
}

/**
 * Generate request fingerprint for additional security
 */
function generateFingerprint(request: Request): string {
  const userAgent = getUserAgent(request);
  const acceptLanguage = request.headers.get('accept-language') || '';
  const acceptEncoding = request.headers.get('accept-encoding') || '';
  
  // Create a simple fingerprint (in production, use a proper hashing library)
  const fingerprint = `${userAgent}:${acceptLanguage}:${acceptEncoding}`;
  return Buffer.from(fingerprint).toString('base64').slice(0, 16);
}

/**
 * Determine rate limit rule based on endpoint with enhanced logic
 */
function getRuleForEndpoint(path: string, method: string): string {
  // WebSocket connections
  if (path.includes('/ws') || path.includes('/websocket')) {
    return RateLimitRule.WEBSOCKET;
  }

  // Auth endpoints (most restrictive)
  if (path.startsWith('/api/auth')) {
    return RateLimitRule.AUTH;
  }

  // Admin endpoints
  if (path.startsWith('/api/admin')) {
    return RateLimitRule.ADMIN;
  }

  // Trading endpoints
  if (path.startsWith('/api/trading') || path.startsWith('/api/orders') || path.startsWith('/api/positions')) {
    return RateLimitRule.TRADING;
  }

  // Indicators endpoints
  if (path.startsWith('/api/indicators') || path.startsWith('/indicators')) {
    return RateLimitRule.INDICATORS;
  }

  // Market data endpoints
  if (path.startsWith('/api/market-data') || path.startsWith('/api/market')) {
    return RateLimitRule.MARKET_DATA;
  }

  // General API endpoints
  if (path.startsWith('/api')) {
    return RateLimitRule.API;
  }

  // Health check and static endpoints (more lenient)
  if (path === '/' || path.startsWith('/health') || path.startsWith('/static')) {
    return RateLimitRule.GLOBAL;
  }

  // Default to global rule
  return RateLimitRule.GLOBAL;
}

/**
 * Enhanced rate limiting middleware with advanced features
 */
export const enhancedRateLimitMiddleware = new Elysia({ name: 'enhanced-rate-limit' }).onRequest(
  async ({ request, set, headers }) => {
    // Extract path from request URL
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const ip = getClientIP(request);
    const userAgent = getUserAgent(request);
    const fingerprint = generateFingerprint(request);
    const ruleId = getRuleForEndpoint(path, method);

    // Build enhanced rate limit key
    const key: RateLimitKey = {
      ip,
      endpoint: path,
      userAgent,
      fingerprint,
      // userId and tenantId can be added from context if available
    };

    const result = await enhancedRateLimitService.checkLimit(key, ruleId);

    // Set enhanced rate limit headers
    set.headers = set.headers || {};
    set.headers['X-RateLimit-Limit'] = String(result.limit);
    set.headers['X-RateLimit-Remaining'] = String(result.remaining);
    set.headers['X-RateLimit-Reset'] = String(Math.floor(result.resetAt / 1000));
    
    // Add additional headers for enhanced monitoring
    if (result.totalHits !== undefined) {
      set.headers['X-RateLimit-Total-Hits'] = String(result.totalHits);
    }
    if (result.windowStart !== undefined) {
      set.headers['X-RateLimit-Window-Start'] = String(Math.floor(result.windowStart / 1000));
    }
    if (result.windowEnd !== undefined) {
      set.headers['X-RateLimit-Window-End'] = String(Math.floor(result.windowEnd / 1000));
    }

    if (!result.allowed) {
      set.status = 429;
      if (result.retryAfter) {
        set.headers['Retry-After'] = String(result.retryAfter);
      }

      // Enhanced error response with more context
      return new Response(
        JSON.stringify({
          error: 'RateLimitError',
          message: 'Rate limit exceeded. Please try again later.',
          statusCode: 429,
          timestamp: new Date().toISOString(),
          context: {
            limit: result.limit,
            remaining: result.remaining,
            resetAt: result.resetAt,
            retryAfter: result.retryAfter,
            totalHits: result.totalHits,
            windowStart: result.windowStart,
            windowEnd: result.windowEnd,
            rule: ruleId,
            endpoint: path,
            method: method,
          },
          suggestions: [
            'Wait for the rate limit to reset',
            'Reduce the frequency of your requests',
            'Contact support if you need higher limits',
          ],
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'X-RateLimit-Limit': String(result.limit),
            'X-RateLimit-Remaining': String(result.remaining),
            'X-RateLimit-Reset': String(Math.floor(result.resetAt / 1000)),
            'Retry-After': String(result.retryAfter || 60),
            'X-RateLimit-Total-Hits': String(result.totalHits || 0),
            'X-RateLimit-Window-Start': String(Math.floor((result.windowStart || 0) / 1000)),
            'X-RateLimit-Window-End': String(Math.floor((result.windowEnd || 0) / 1000)),
          },
        }
      );
    }
    return; // Explicit return for TypeScript
  }
);

/**
 * Create a specialized rate limiting middleware for specific endpoints
 */
export function createSpecializedRateLimitMiddleware(ruleId: string, customKeyGenerator?: (request: Request) => RateLimitKey) {
  return new Elysia({ name: `rate-limit-${ruleId}` }).onRequest(
    async ({ request, set }) => {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method;

      const ip = getClientIP(request);
      const userAgent = getUserAgent(request);
      const fingerprint = generateFingerprint(request);

      // Use custom key generator if provided
      const key: RateLimitKey = customKeyGenerator ? customKeyGenerator(request) : {
        ip,
        endpoint: path,
        userAgent,
        fingerprint,
      };

      const result = await enhancedRateLimitService.checkLimit(key, ruleId);

      // Set rate limit headers
      set.headers = set.headers || {};
      set.headers['X-RateLimit-Limit'] = String(result.limit);
      set.headers['X-RateLimit-Remaining'] = String(result.remaining);
      set.headers['X-RateLimit-Reset'] = String(Math.floor(result.resetAt / 1000));

      if (!result.allowed) {
        set.status = 429;
        if (result.retryAfter) {
          set.headers['Retry-After'] = String(result.retryAfter);
        }

        return new Response(
          JSON.stringify({
            error: 'RateLimitError',
            message: 'Rate limit exceeded. Please try again later.',
            statusCode: 429,
            timestamp: new Date().toISOString(),
            context: {
              limit: result.limit,
              remaining: result.remaining,
              resetAt: result.resetAt,
              retryAfter: result.retryAfter,
              rule: ruleId,
              endpoint: path,
              method: method,
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'X-RateLimit-Limit': String(result.limit),
              'X-RateLimit-Remaining': String(result.remaining),
              'X-RateLimit-Reset': String(Math.floor(result.resetAt / 1000)),
              'Retry-After': String(result.retryAfter || 60),
            },
          }
        );
      }
      return;
    }
  );
}
