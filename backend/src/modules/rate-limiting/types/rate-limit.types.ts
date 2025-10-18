/**
 * Rate Limiting Types
 * Enhanced type definitions for rate limiting module with security and performance improvements
 */

/**
 * Rate limit configuration for a specific rule
 */
export interface RateLimitConfig {
  id: string;
  maxRequests: number;
  windowMs: number;
  message?: string;
  statusCode?: number;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  keyGenerator?: (key: RateLimitKey) => string;
  onLimitReached?: (key: RateLimitKey, config: RateLimitConfig) => void;
  onLimitExceeded?: (key: RateLimitKey, config: RateLimitConfig) => void;
}

/**
 * Enhanced rate limit result after checking
 */
export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfter?: number;
  totalHits?: number;
  windowStart?: number;
  windowEnd?: number;
}

/**
 * Enhanced rate limit key for identifying requests
 */
export interface RateLimitKey {
  ip: string;
  userId?: string;
  tenantId?: string;
  endpoint: string;
  userAgent?: string;
  apiKey?: string;
  tenantId?: string;
  country?: string;
  fingerprint?: string;
}

/**
 * Enhanced rate limit statistics with detailed breakdown
 */
export interface RateLimitStats {
  totalRequests: number;
  blockedRequests: number;
  allowedRequests: number;
  blockRate: number;
  rules: Record<string, RuleStats>;
  topBlockedIPs: Array<{ ip: string; count: number }>;
  topBlockedEndpoints: Array<{ endpoint: string; count: number }>;
  hourlyStats: Array<{ hour: string; requests: number; blocked: number }>;
  lastReset: number;
}

/**
 * Statistics for a specific rule
 */
export interface RuleStats {
  totalRequests: number;
  blockedRequests: number;
  allowedRequests: number;
  blockRate: number;
  averageRequestsPerMinute: number;
  peakRequestsPerMinute: number;
}

/**
 * IP validation result
 */
export interface IPValidationResult {
  isValid: boolean;
  ip: string;
  isPrivate: boolean;
  isReserved: boolean;
  isLoopback: boolean;
  country?: string;
  riskScore: number;
}

/**
 * Rate limit bypass configuration
 */
export interface BypassConfig {
  whitelist: string[];
  blacklist: string[];
  trustedProxies: string[];
  skipPatterns: string[];
  skipHeaders: Record<string, string>;
}

/**
 * Adaptive rate limiting configuration
 */
export interface AdaptiveConfig {
  enabled: boolean;
  goodClientMultiplier: number;
  badClientDivisor: number;
  minRequests: number;
  maxRequests: number;
  learningPeriodMs: number;
  trustThreshold: number;
}

/**
 * Cache configuration for rate limiting
 */
export interface CacheConfig {
  enabled: boolean;
  ttl: number;
  maxSize: number;
  cleanupInterval: number;
}

/**
 * Predefined rate limit rules
 */
export enum RateLimitRule {
  GLOBAL = 'global',
  AUTH = 'auth',
  API = 'api',
  ADMIN = 'admin',
  TRADING = 'trading',
  INDICATORS = 'indicators',
  MARKET_DATA = 'market-data',
  WEBSOCKET = 'websocket',
}

/**
 * Rate limiting strategies
 */
export enum RateLimitStrategy {
  FIXED_WINDOW = 'fixed-window',
  SLIDING_WINDOW = 'sliding-window',
  TOKEN_BUCKET = 'token-bucket',
  LEAKY_BUCKET = 'leaky-bucket',
}

/**
 * Rate limit event types
 */
export enum RateLimitEvent {
  LIMIT_REACHED = 'limit_reached',
  LIMIT_EXCEEDED = 'limit_exceeded',
  WHITELIST_BYPASS = 'whitelist_bypass',
  BLACKLIST_BLOCK = 'blacklist_block',
  ADAPTIVE_ADJUSTMENT = 'adaptive_adjustment',
}
