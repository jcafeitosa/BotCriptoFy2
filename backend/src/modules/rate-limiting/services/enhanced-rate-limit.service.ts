/**
 * Enhanced Rate Limiting Service
 * Advanced rate limiting with security, performance, and multi-tenancy support
 */

import redis from '@/utils/redis';
import logger from '@/utils/logger';
import type {
  RateLimitConfig,
  RateLimitResult,
  RateLimitKey,
  RateLimitStats,
  RuleStats,
  IPValidationResult,
  BypassConfig,
  AdaptiveConfig,
  CacheConfig,
  RateLimitStrategy,
  RateLimitEvent,
} from '../types/rate-limit.types';
import { RateLimitRule } from '../types/rate-limit.types';

/**
 * Enhanced Rate Limiting Service with advanced features
 */
class EnhancedRateLimitService {
  private configs: Map<string, RateLimitConfig> = new Map();
  private stats: RateLimitStats = {
    totalRequests: 0,
    blockedRequests: 0,
    allowedRequests: 0,
    blockRate: 0,
    rules: {},
    topBlockedIPs: [],
    topBlockedEndpoints: [],
    hourlyStats: [],
    lastReset: Date.now(),
  };
  private bypassConfig: BypassConfig = {
    whitelist: [],
    blacklist: [],
    trustedProxies: [],
    skipPatterns: [],
    skipHeaders: {},
  };
  private adaptiveConfig: AdaptiveConfig = {
    enabled: false,
    goodClientMultiplier: 1.2,
    badClientDivisor: 0.8,
    minRequests: 1,
    maxRequests: 1000,
    learningPeriodMs: 300000, // 5 minutes
    trustThreshold: 0.9,
  };
  private cacheConfig: CacheConfig = {
    enabled: true,
    ttl: 300000, // 5 minutes
    maxSize: 10000,
    cleanupInterval: 60000, // 1 minute
  };
  private clientTrust: Map<string, { score: number; lastSeen: number; requests: number }> = new Map();
  private cache: Map<string, { result: RateLimitResult; timestamp: number }> = new Map();

  constructor() {
    this.initializeDefaultConfigs();
    this.startCleanupInterval();
  }

  /**
   * Initialize default rate limit configurations
   */
  private initializeDefaultConfigs(): void {
    // Global rate limit: 100 requests per minute
    this.configs.set(RateLimitRule.GLOBAL, {
      id: RateLimitRule.GLOBAL,
      maxRequests: 100,
      windowMs: 60000,
      message: 'Too many requests, please try again later',
      statusCode: 429,
    });

    // Auth endpoints: 10 requests per minute
    this.configs.set(RateLimitRule.AUTH, {
      id: RateLimitRule.AUTH,
      maxRequests: 10,
      windowMs: 60000,
      message: 'Too many authentication attempts',
      statusCode: 429,
    });

    // API endpoints: 60 requests per minute
    this.configs.set(RateLimitRule.API, {
      id: RateLimitRule.API,
      maxRequests: 60,
      windowMs: 60000,
      message: 'API rate limit exceeded',
      statusCode: 429,
    });

    // Admin endpoints: 30 requests per minute
    this.configs.set(RateLimitRule.ADMIN, {
      id: RateLimitRule.ADMIN,
      maxRequests: 30,
      windowMs: 60000,
      message: 'Admin API rate limit exceeded',
      statusCode: 429,
    });

    // Trading endpoints: 50 requests per minute
    this.configs.set(RateLimitRule.TRADING, {
      id: RateLimitRule.TRADING,
      maxRequests: 50,
      windowMs: 60000,
      message: 'Trading rate limit exceeded',
      statusCode: 429,
    });

    // Indicators endpoints: 40 requests per minute
    this.configs.set(RateLimitRule.INDICATORS, {
      id: RateLimitRule.INDICATORS,
      maxRequests: 40,
      windowMs: 60000,
      message: 'Indicators rate limit exceeded',
      statusCode: 429,
    });

    // Market data endpoints: 100 requests per minute
    this.configs.set(RateLimitRule.MARKET_DATA, {
      id: RateLimitRule.MARKET_DATA,
      maxRequests: 100,
      windowMs: 60000,
      message: 'Market data rate limit exceeded',
      statusCode: 429,
    });

    // WebSocket connections: 10 per minute
    this.configs.set(RateLimitRule.WEBSOCKET, {
      id: RateLimitRule.WEBSOCKET,
      maxRequests: 10,
      windowMs: 60000,
      message: 'WebSocket connection rate limit exceeded',
      statusCode: 429,
    });

    logger.info('Enhanced rate limit configurations initialized', {
      source: 'enhanced-rate-limit-service',
      rules: Array.from(this.configs.keys()),
    });
  }

  /**
   * Validate and sanitize IP address
   */
  private validateIP(ip: string): IPValidationResult {
    const result: IPValidationResult = {
      isValid: false,
      ip: 'unknown',
      isPrivate: false,
      isReserved: false,
      isLoopback: false,
      riskScore: 0,
    };

    if (!ip || ip === 'unknown') {
      return result;
    }

    // Basic IP validation
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;

    if (!ipv4Regex.test(ip) && !ipv6Regex.test(ip)) {
      return result;
    }

    result.isValid = true;
    result.ip = ip;

    // Check if private IP
    const privateRanges = [
      /^10\./,
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
      /^192\.168\./,
      /^127\./,
      /^::1$/,
      /^fc00:/,
      /^fe80:/,
    ];

    result.isPrivate = privateRanges.some(range => range.test(ip));
    result.isLoopback = ip === '127.0.0.1' || ip === '::1';
    result.isReserved = result.isPrivate || result.isLoopback;

    // Calculate risk score
    if (result.isPrivate) {
      result.riskScore = 0.1; // Low risk for private IPs
    } else if (result.isLoopback) {
      result.riskScore = 0.0; // No risk for loopback
    } else {
      result.riskScore = 0.5; // Medium risk for public IPs
    }

    return result;
  }

  /**
   * Check if IP should be bypassed
   */
  private shouldBypass(key: RateLimitKey): boolean {
    const ipValidation = this.validateIP(key.ip);
    
    if (!ipValidation.isValid) {
      return false;
    }

    // Check whitelist
    if (this.bypassConfig.whitelist.includes(key.ip)) {
      logger.info('Rate limit bypassed - whitelisted IP', {
        source: 'enhanced-rate-limit-service',
        ip: key.ip,
        endpoint: key.endpoint,
      });
      return true;
    }

    // Check blacklist
    if (this.bypassConfig.blacklist.includes(key.ip)) {
      logger.warn('Request blocked - blacklisted IP', {
        source: 'enhanced-rate-limit-service',
        ip: key.ip,
        endpoint: key.endpoint,
      });
      return true; // Return true to indicate bypass (blocking)
    }

    // Check skip patterns
    for (const pattern of this.bypassConfig.skipPatterns) {
      if (key.endpoint.includes(pattern)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Get adaptive rate limit based on client behavior
   */
  private getAdaptiveLimit(key: RateLimitKey, baseLimit: number): number {
    if (!this.adaptiveConfig.enabled) {
      return baseLimit;
    }

    const clientKey = `${key.ip}:${key.userId || 'anonymous'}`;
    const clientData = this.clientTrust.get(clientKey);

    if (!clientData) {
      return baseLimit;
    }

    const { score, requests } = clientData;
    const now = Date.now();
    const timeSinceLastSeen = now - clientData.lastSeen;

    // Reset trust if too much time has passed
    if (timeSinceLastSeen > this.adaptiveConfig.learningPeriodMs) {
      this.clientTrust.delete(clientKey);
      return baseLimit;
    }

    // Calculate adaptive multiplier
    let multiplier = 1.0;
    if (score > this.adaptiveConfig.trustThreshold) {
      multiplier = this.adaptiveConfig.goodClientMultiplier;
    } else if (score < 0.5) {
      multiplier = this.adaptiveConfig.badClientDivisor;
    }

    const adaptiveLimit = Math.floor(baseLimit * multiplier);
    return Math.max(
      this.adaptiveConfig.minRequests,
      Math.min(this.adaptiveConfig.maxRequests, adaptiveLimit)
    );
  }

  /**
   * Update client trust score
   */
  private updateClientTrust(key: RateLimitKey, allowed: boolean): void {
    if (!this.adaptiveConfig.enabled) {
      return;
    }

    const clientKey = `${key.ip}:${key.userId || 'anonymous'}`;
    const now = Date.now();
    const existing = this.clientTrust.get(clientKey) || {
      score: 0.5,
      lastSeen: now,
      requests: 0,
    };

    // Update score based on behavior
    const scoreDelta = allowed ? 0.01 : -0.05;
    const newScore = Math.max(0, Math.min(1, existing.score + scoreDelta));

    this.clientTrust.set(clientKey, {
      score: newScore,
      lastSeen: now,
      requests: existing.requests + 1,
    });
  }

  /**
   * Check if request is within rate limit using sliding window algorithm
   */
  async checkLimit(key: RateLimitKey, ruleId: string = RateLimitRule.GLOBAL): Promise<RateLimitResult> {
    this.stats.totalRequests++;

    // Validate IP
    const ipValidation = this.validateIP(key.ip);
    if (!ipValidation.isValid) {
      logger.warn('Invalid IP address detected', {
        source: 'enhanced-rate-limit-service',
        ip: key.ip,
        endpoint: key.endpoint,
      });
    }

    // Check bypass conditions
    if (this.shouldBypass(key)) {
      // Check if it's blacklisted (should be blocked)
      if (this.bypassConfig.blacklist.includes(key.ip)) {
        this.stats.blockedRequests++;
        this.updateBlockRate();
        return {
          allowed: false,
          limit: 0,
          remaining: 0,
          resetAt: Date.now() + 60000,
        };
      }
      
      // Whitelisted or skip pattern - allow
      this.stats.allowedRequests++;
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetAt: Date.now() + 60000,
      };
    }

    const config = this.configs.get(ruleId);
    if (!config) {
      logger.warn('Rate limit rule not found, allowing request', {
        source: 'enhanced-rate-limit-service',
        ruleId,
      });
      return {
        allowed: true,
        limit: 0,
        remaining: 0,
        resetAt: Date.now(),
      };
    }

    // Get adaptive limit
    const adaptiveLimit = this.getAdaptiveLimit(key, config.maxRequests);
    const redisKey = this.buildRedisKey(key, ruleId);
    const now = Date.now();
    const windowStart = now - config.windowMs;

    try {
      // Use Redis pipeline for atomic operations
      const pipeline = redis.pipeline();
      
      // Remove expired entries (sliding window)
      pipeline.zremrangebyscore(redisKey, '-inf', windowStart);
      
      // Count current requests
      pipeline.zcard(redisKey);
      
      // Add current request with timestamp
      pipeline.zadd(redisKey, now, `${now}-${Math.random()}`);
      
      // Set expiration
      pipeline.expire(redisKey, Math.ceil(config.windowMs / 1000));
      
      const results = await pipeline.exec();
      const currentCount = results?.[1]?.[1] as number || 0;

      const allowed = currentCount < adaptiveLimit;
      const remaining = Math.max(0, adaptiveLimit - currentCount - 1);
      const resetAt = now + config.windowMs;

      if (!allowed) {
        this.stats.blockedRequests++;
        this.updateBlockRate();
        this.updateClientTrust(key, false);

        const retryAfter = Math.ceil(config.windowMs / 1000);

        logger.warn('Rate limit exceeded', {
          source: 'enhanced-rate-limit-service',
          key: redisKey,
          count: currentCount,
          limit: adaptiveLimit,
          originalLimit: config.maxRequests,
          adaptive: adaptiveLimit !== config.maxRequests,
        });

        return {
          allowed: false,
          limit: adaptiveLimit,
          remaining: 0,
          resetAt,
          retryAfter,
          totalHits: currentCount,
          windowStart,
          windowEnd: now,
        };
      }

      this.stats.allowedRequests++;
      this.updateBlockRate();
      this.updateClientTrust(key, true);

      return {
        allowed: true,
        limit: adaptiveLimit,
        remaining,
        resetAt,
        totalHits: currentCount + 1,
        windowStart,
        windowEnd: now,
      };
    } catch (error) {
      logger.error('Rate limit check failed', {
        source: 'enhanced-rate-limit-service',
        error: error instanceof Error ? error.message : String(error),
      });

      // Fail open - allow request on error
      this.stats.allowedRequests++;
      this.updateBlockRate();
      return {
        allowed: true,
        limit: config.maxRequests,
        remaining: config.maxRequests,
        resetAt: now + config.windowMs,
        totalHits: 0,
        windowStart: now - config.windowMs,
        windowEnd: now,
      };
    }
  }

  /**
   * Build Redis key for rate limiting
   */
  private buildRedisKey(key: RateLimitKey, ruleId: string): string {
    const parts = ['rate-limit', ruleId];

    if (key.userId) {
      parts.push(`user:${key.userId}`);
    } else {
      parts.push(`ip:${key.ip}`);
    }

    if (key.tenantId) {
      parts.push(`tenant:${key.tenantId}`);
    }

    if (key.apiKey) {
      parts.push(`key:${key.apiKey}`);
    }

    parts.push(key.endpoint);

    return parts.join(':');
  }

  /**
   * Update block rate statistic
   */
  private updateBlockRate(): void {
    if (this.stats.totalRequests > 0) {
      this.stats.blockRate = this.stats.blockedRequests / this.stats.totalRequests;
    }
  }

  /**
   * Get enhanced rate limit statistics
   */
  getStats(): RateLimitStats {
    // Update rule-specific stats
    for (const [ruleId, config] of this.configs) {
      if (!this.stats.rules[ruleId]) {
        this.stats.rules[ruleId] = {
          totalRequests: 0,
          blockedRequests: 0,
          allowedRequests: 0,
          blockRate: 0,
          averageRequestsPerMinute: 0,
          peakRequestsPerMinute: 0,
        };
      }
    }

    // Return a deep copy to prevent external modification
    return JSON.parse(JSON.stringify(this.stats));
  }

  /**
   * Clear statistics
   */
  clearStats(): void {
    this.stats = {
      totalRequests: 0,
      blockedRequests: 0,
      allowedRequests: 0,
      blockRate: 0,
      rules: {},
      topBlockedIPs: [],
      topBlockedEndpoints: [],
      hourlyStats: [],
      lastReset: Date.now(),
    };
    this.clientTrust.clear();
    this.cache.clear();
  }

  /**
   * Reset rate limit for a specific key
   */
  async reset(key: RateLimitKey, ruleId: string): Promise<void> {
    const redisKey = this.buildRedisKey(key, ruleId);
    await redis.del(redisKey);
    logger.info('Rate limit reset', {
      source: 'enhanced-rate-limit-service',
      key: redisKey,
    });
  }

  /**
   * Add IP to whitelist
   */
  addToWhitelist(ip: string): void {
    if (!this.bypassConfig.whitelist.includes(ip)) {
      this.bypassConfig.whitelist.push(ip);
      logger.info('IP added to whitelist', {
        source: 'enhanced-rate-limit-service',
        ip,
      });
    }
  }

  /**
   * Add IP to blacklist
   */
  addToBlacklist(ip: string): void {
    if (!this.bypassConfig.blacklist.includes(ip)) {
      this.bypassConfig.blacklist.push(ip);
      logger.info('IP added to blacklist', {
        source: 'enhanced-rate-limit-service',
        ip,
      });
    }
  }

  /**
   * Update bypass configuration
   */
  updateBypassConfig(config: Partial<BypassConfig>): void {
    this.bypassConfig = { ...this.bypassConfig, ...config };
    logger.info('Bypass configuration updated', {
      source: 'enhanced-rate-limit-service',
      config,
    });
  }

  /**
   * Update adaptive configuration
   */
  updateAdaptiveConfig(config: Partial<AdaptiveConfig>): void {
    this.adaptiveConfig = { ...this.adaptiveConfig, ...config };
    logger.info('Adaptive configuration updated', {
      source: 'enhanced-rate-limit-service',
      config,
    });
  }

  /**
   * Start cleanup interval for cache and trust data
   */
  private startCleanupInterval(): void {
    setInterval(() => {
      const now = Date.now();
      
      // Clean up old trust data
      for (const [key, data] of this.clientTrust.entries()) {
        if (now - data.lastSeen > this.adaptiveConfig.learningPeriodMs * 2) {
          this.clientTrust.delete(key);
        }
      }

      // Clean up old cache entries
      if (this.cacheConfig.enabled) {
        for (const [key, data] of this.cache.entries()) {
          if (now - data.timestamp > this.cacheConfig.ttl) {
            this.cache.delete(key);
          }
        }
      }
    }, this.cacheConfig.cleanupInterval);
  }
}

// Export singleton instance
export const enhancedRateLimitService = new EnhancedRateLimitService();
