/**
 * Enhanced Rate Limiting Routes
 * Advanced administrative endpoints for rate limiting management
 */

import { Elysia, t } from 'elysia';
import { enhancedRateLimitService } from '../services/enhanced-rate-limit.service';
import { requireAdmin } from '@/modules/security/middleware/rbac.middleware';
import logger from '@/utils/logger';
import type { RateLimitKey, BypassConfig, AdaptiveConfig } from '../types/rate-limit.types';
import { RateLimitRule } from '../types/rate-limit.types';

export const enhancedRateLimitRoutes = new Elysia({ prefix: '/api/rate-limit', name: 'enhanced-rate-limit-routes' })
  .use(requireAdmin())

  /**
   * Get enhanced rate limiting statistics
   */
  .get(
    '/stats',
    async () => {
      const stats = enhancedRateLimitService.getStats();

      logger.info('Enhanced rate limit stats requested', {
        source: 'enhanced-rate-limit-routes',
        stats,
      });

      return {
        success: true,
        data: stats,
        timestamp: new Date().toISOString(),
      };
    },
    {
      detail: {
        summary: 'Get enhanced rate limiting statistics',
        description: 'Returns detailed statistics about rate limiting activity including rules, top blocked IPs, and hourly stats',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Clear rate limiting statistics
   */
  .post(
    '/stats/clear',
    async () => {
      enhancedRateLimitService.clearStats();

      logger.info('Enhanced rate limit stats cleared', {
        source: 'enhanced-rate-limit-routes',
      });

      return {
        success: true,
        message: 'Enhanced rate limiting statistics cleared',
        timestamp: new Date().toISOString(),
      };
    },
    {
      detail: {
        summary: 'Clear enhanced rate limiting statistics',
        description: 'Resets all rate limiting statistics to zero including trust scores and cache',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Reset rate limit for a specific key
   */
  .post(
    '/reset',
    async ({ body }: any) => {
      await enhancedRateLimitService.reset(
        {
          ip: body.ip,
          endpoint: body.endpoint,
          userId: body.userId,
          tenantId: body.tenantId,
          apiKey: body.apiKey,
        },
        body.ruleId
      );

      logger.info('Enhanced rate limit reset', {
        source: 'enhanced-rate-limit-routes',
        body,
      });

      return {
        success: true,
        message: 'Rate limit reset successfully',
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        ip: t.String(),
        endpoint: t.String(),
        ruleId: t.String(),
        userId: t.Optional(t.String()),
        tenantId: t.Optional(t.String()),
        apiKey: t.Optional(t.String()),
      }),
      detail: {
        summary: 'Reset rate limit for a specific key',
        description: 'Removes rate limiting restrictions for a specific user/IP combination',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Add IP to whitelist
   */
  .post(
    '/whitelist',
    async ({ body }: any) => {
      enhancedRateLimitService.addToWhitelist(body.ip);

      logger.info('IP added to whitelist', {
        source: 'enhanced-rate-limit-routes',
        ip: body.ip,
      });

      return {
        success: true,
        message: `IP ${body.ip} added to whitelist`,
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        ip: t.String(),
      }),
      detail: {
        summary: 'Add IP to whitelist',
        description: 'Adds an IP address to the rate limiting whitelist',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Add IP to blacklist
   */
  .post(
    '/blacklist',
    async ({ body }: any) => {
      enhancedRateLimitService.addToBlacklist(body.ip);

      logger.info('IP added to blacklist', {
        source: 'enhanced-rate-limit-routes',
        ip: body.ip,
      });

      return {
        success: true,
        message: `IP ${body.ip} added to blacklist`,
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        ip: t.String(),
      }),
      detail: {
        summary: 'Add IP to blacklist',
        description: 'Adds an IP address to the rate limiting blacklist',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Update bypass configuration
   */
  .put(
    '/bypass-config',
    async ({ body }: any) => {
      enhancedRateLimitService.updateBypassConfig(body);

      logger.info('Bypass configuration updated', {
        source: 'enhanced-rate-limit-routes',
        config: body,
      });

      return {
        success: true,
        message: 'Bypass configuration updated successfully',
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        whitelist: t.Optional(t.Array(t.String())),
        blacklist: t.Optional(t.Array(t.String())),
        trustedProxies: t.Optional(t.Array(t.String())),
        skipPatterns: t.Optional(t.Array(t.String())),
        skipHeaders: t.Optional(t.Record(t.String(), t.String())),
      }),
      detail: {
        summary: 'Update bypass configuration',
        description: 'Updates the bypass configuration for rate limiting',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Update adaptive configuration
   */
  .put(
    '/adaptive-config',
    async ({ body }: any) => {
      enhancedRateLimitService.updateAdaptiveConfig(body);

      logger.info('Adaptive configuration updated', {
        source: 'enhanced-rate-limit-routes',
        config: body,
      });

      return {
        success: true,
        message: 'Adaptive configuration updated successfully',
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        enabled: t.Optional(t.Boolean()),
        goodClientMultiplier: t.Optional(t.Number()),
        badClientDivisor: t.Optional(t.Number()),
        minRequests: t.Optional(t.Number()),
        maxRequests: t.Optional(t.Number()),
        learningPeriodMs: t.Optional(t.Number()),
        trustThreshold: t.Optional(t.Number()),
      }),
      detail: {
        summary: 'Update adaptive configuration',
        description: 'Updates the adaptive rate limiting configuration',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Get current bypass configuration
   */
  .get(
    '/bypass-config',
    async () => {
      // Note: In a real implementation, you would expose getter methods
      return {
        success: true,
        message: 'Bypass configuration retrieved',
        timestamp: new Date().toISOString(),
        note: 'This endpoint would return the current bypass configuration',
      };
    },
    {
      detail: {
        summary: 'Get bypass configuration',
        description: 'Retrieves the current bypass configuration',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Get current adaptive configuration
   */
  .get(
    '/adaptive-config',
    async () => {
      // Note: In a real implementation, you would expose getter methods
      return {
        success: true,
        message: 'Adaptive configuration retrieved',
        timestamp: new Date().toISOString(),
        note: 'This endpoint would return the current adaptive configuration',
      };
    },
    {
      detail: {
        summary: 'Get adaptive configuration',
        description: 'Retrieves the current adaptive rate limiting configuration',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Test rate limit for a specific key
   */
  .post(
    '/test',
    async ({ body }: any) => {
      const key: RateLimitKey = {
        ip: body.ip,
        endpoint: body.endpoint,
        userId: body.userId,
        tenantId: body.tenantId,
        apiKey: body.apiKey,
      };

      const result = await enhancedRateLimitService.checkLimit(key, body.ruleId);

      logger.info('Rate limit test performed', {
        source: 'enhanced-rate-limit-routes',
        key,
        result,
      });

      return {
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
      };
    },
    {
      body: t.Object({
        ip: t.String(),
        endpoint: t.String(),
        ruleId: t.String(),
        userId: t.Optional(t.String()),
        tenantId: t.Optional(t.String()),
        apiKey: t.Optional(t.String()),
      }),
      detail: {
        summary: 'Test rate limit for a specific key',
        description: 'Tests rate limiting for a specific key without affecting the actual counters',
        tags: ['Rate Limiting'],
      },
    }
  )

  /**
   * Get rate limit rules
   */
  .get(
    '/rules',
    async () => {
      const rules = Object.values(RateLimitRule);

      return {
        success: true,
        data: {
          rules: rules.map(rule => ({
            id: rule,
            name: rule.toUpperCase(),
            description: `Rate limiting rule for ${rule} endpoints`,
          })),
        },
        timestamp: new Date().toISOString(),
      };
    },
    {
      detail: {
        summary: 'Get available rate limit rules',
        description: 'Returns all available rate limiting rules',
        tags: ['Rate Limiting'],
      },
    }
  );
