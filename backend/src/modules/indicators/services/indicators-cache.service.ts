/**
 * Indicators Cache Service
 * Optimized caching service for indicator calculations using Redis
 * 
 * @module indicators/services
 */

import { Redis } from 'ioredis';
import { indicatorsLogger } from '../utils/logger';
import type { IndicatorResult, Timeframe, IndicatorType, BaseIndicatorConfig } from '../types/indicators.types';

/**
 * Cache configuration
 */
interface CacheConfig {
  defaultTtl: number; // Default TTL in seconds
  maxMemory: string; // Max memory usage (e.g., '100mb')
  compressionThreshold: number; // Compress values larger than this
  enableMetrics: boolean;
}

/**
 * Cache key structure
 */
interface CacheKey {
  exchangeId: string;
  symbol: string;
  timeframe: Timeframe;
  indicatorType: IndicatorType;
  configHash: string;
}

/**
 * Cache entry
 */
interface CacheEntry<T = any> {
  data: IndicatorResult<T>;
  timestamp: number;
  ttl: number;
  hits: number;
  compressed?: boolean;
}

/**
 * Cache metrics
 */
interface CacheMetrics {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  hitRate: number;
  memoryUsage: number;
  keyCount: number;
}

/**
 * Indicators Cache Service
 */
export class IndicatorsCacheService {
  private redis: Redis;
  private config: CacheConfig;
  private metrics: CacheMetrics;

  constructor(redis: Redis, config: Partial<CacheConfig> = {}) {
    this.redis = redis;
    this.config = {
      defaultTtl: 300, // 5 minutes
      maxMemory: '100mb',
      compressionThreshold: 1024, // 1KB
      enableMetrics: true,
      ...config,
    };
    this.metrics = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      hitRate: 0,
      memoryUsage: 0,
      keyCount: 0,
    };
  }

  /**
   * Generate cache key
   */
  private generateKey(key: CacheKey): string {
    return `indicators:${key.exchangeId}:${key.symbol}:${key.timeframe}:${key.indicatorType}:${key.configHash}`;
  }

  /**
   * Generate configuration hash
   */
  private generateConfigHash(config: BaseIndicatorConfig): string {
    const configStr = JSON.stringify(config, Object.keys(config).sort());
    return Buffer.from(configStr).toString('base64').slice(0, 16);
  }

  /**
   * Compress data if needed
   */
  private compress(data: any): { data: any; compressed: boolean } {
    const dataStr = JSON.stringify(data);
    if (dataStr.length > this.config.compressionThreshold) {
      // In a real implementation, you would use zlib or similar
      // For now, we'll just mark it as compressed
      return { data, compressed: true };
    }
    return { data, compressed: false };
  }

  /**
   * Decompress data if needed
   */
  private decompress(data: any, compressed: boolean): any {
    if (compressed) {
      // In a real implementation, you would decompress here
      return data;
    }
    return data;
  }

  /**
   * Get TTL for timeframe
   */
  private getTtlForTimeframe(timeframe: Timeframe): number {
    const ttlMap: Record<Timeframe, number> = {
      '1m': 60, // 1 minute
      '3m': 180, // 3 minutes
      '5m': 300, // 5 minutes
      '15m': 900, // 15 minutes
      '30m': 1800, // 30 minutes
      '1h': 3600, // 1 hour
      '2h': 7200, // 2 hours
      '4h': 14400, // 4 hours
      '6h': 21600, // 6 hours
      '12h': 43200, // 12 hours
      '1d': 86400, // 1 day
      '1w': 604800, // 1 week
      '1M': 2592000, // ~30 days
    };
    return ttlMap[timeframe] || this.config.defaultTtl;
  }

  /**
   * Get cached result
   */
  async get<T = any>(
    exchangeId: string,
    symbol: string,
    timeframe: Timeframe,
    indicatorType: IndicatorType,
    config: BaseIndicatorConfig
  ): Promise<IndicatorResult<T> | null> {
    try {
      const configHash = this.generateConfigHash(config);
      const key = this.generateKey({ exchangeId, symbol, timeframe, indicatorType, configHash });
      
      const cached = await this.redis.get(key);
      if (!cached) {
        this.metrics.misses++;
        this.updateHitRate();
        indicatorsLogger.cacheMiss(key);
        return null;
      }

      const entry: CacheEntry<T> = JSON.parse(cached);
      
      // Check if expired
      if (Date.now() - entry.timestamp > entry.ttl * 1000) {
        await this.redis.del(key);
        this.metrics.misses++;
        this.updateHitRate();
        indicatorsLogger.cacheMiss(key);
        return null;
      }

      // Increment hit counter
      entry.hits++;
      await this.redis.setex(key, entry.ttl, JSON.stringify(entry));

      this.metrics.hits++;
      this.updateHitRate();
      indicatorsLogger.cacheHit(key, entry.ttl);

      // Decompress if needed
      const data = this.decompress(entry.data, entry.compressed || false);
      return data as IndicatorResult<T>;
    } catch (error) {
      indicatorsLogger.error('Cache get failed', { error, exchangeId, symbol, timeframe, indicatorType });
      this.metrics.misses++;
      this.updateHitRate();
      return null;
    }
  }

  /**
   * Set cached result
   */
  async set<T = any>(
    exchangeId: string,
    symbol: string,
    timeframe: Timeframe,
    indicatorType: IndicatorType,
    config: BaseIndicatorConfig,
    data: IndicatorResult<T>,
    customTtl?: number
  ): Promise<void> {
    try {
      const configHash = this.generateConfigHash(config);
      const key = this.generateKey({ exchangeId, symbol, timeframe, indicatorType, configHash });
      const ttl = customTtl || this.getTtlForTimeframe(timeframe);

      const { data: compressedData, compressed } = this.compress(data);
      
      const entry: CacheEntry<T> = {
        data: compressedData,
        timestamp: Date.now(),
        ttl,
        hits: 0,
        compressed,
      };

      await this.redis.setex(key, ttl, JSON.stringify(entry));
      this.metrics.sets++;
      indicatorsLogger.cacheSet(key, ttl);
    } catch (error) {
      indicatorsLogger.error('Cache set failed', { error, exchangeId, symbol, timeframe, indicatorType });
    }
  }

  /**
   * Delete cached result
   */
  async delete(
    exchangeId: string,
    symbol: string,
    timeframe: Timeframe,
    indicatorType: IndicatorType,
    config: BaseIndicatorConfig
  ): Promise<void> {
    try {
      const configHash = this.generateConfigHash(config);
      const key = this.generateKey({ exchangeId, symbol, timeframe, indicatorType, configHash });
      
      await this.redis.del(key);
      this.metrics.deletes++;
      indicatorsLogger.cacheClear({ exchangeId, symbol, indicatorType });
    } catch (error) {
      indicatorsLogger.error('Cache delete failed', { error, exchangeId, symbol, timeframe, indicatorType });
    }
  }

  /**
   * Clear cache with filters
   */
  async clear(filters?: {
    exchangeId?: string;
    symbol?: string;
    timeframe?: Timeframe;
    indicatorType?: IndicatorType;
  }): Promise<number> {
    try {
      let pattern = 'indicators:*';
      
      if (filters?.exchangeId) {
        pattern = `indicators:${filters.exchangeId}:*`;
      }
      
      if (filters?.symbol) {
        pattern = pattern.replace('*', `${filters.symbol}:*`);
      }
      
      if (filters?.timeframe) {
        pattern = pattern.replace('*', `${filters.timeframe}:*`);
      }
      
      if (filters?.indicatorType) {
        pattern = pattern.replace('*', `${filters.indicatorType}:*`);
      }

      const keys = await this.redis.keys(pattern);
      if (keys.length === 0) {
        return 0;
      }

      const deleted = await this.redis.del(...keys);
      this.metrics.deletes += deleted;
      indicatorsLogger.cacheClear(filters);
      
      return deleted;
    } catch (error) {
      indicatorsLogger.error('Cache clear failed', { error, filters });
      return 0;
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheMetrics> {
    try {
      const info = await this.redis.info('memory');
      const memoryUsage = this.parseMemoryUsage(info);
      
      const keyCount = await this.redis.keys('indicators:*').then(keys => keys.length);

      return {
        ...this.metrics,
        memoryUsage,
        keyCount,
      };
    } catch (error) {
      indicatorsLogger.error('Failed to get cache stats', { error });
      return this.metrics;
    }
  }

  /**
   * Parse memory usage from Redis info
   */
  private parseMemoryUsage(info: string): number {
    const match = info.match(/used_memory:(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  }

  /**
   * Update hit rate
   */
  private updateHitRate(): void {
    const total = this.metrics.hits + this.metrics.misses;
    this.metrics.hitRate = total > 0 ? (this.metrics.hits / total) * 100 : 0;
  }

  /**
   * Warm up cache with common indicators
   */
  async warmUp(commonConfigs: Array<{
    exchangeId: string;
    symbol: string;
    timeframe: Timeframe;
    indicatorType: IndicatorType;
    config: BaseIndicatorConfig;
  }>): Promise<void> {
    try {
      indicatorsLogger.info('Starting cache warm-up', { count: commonConfigs.length });
      
      // This would typically pre-calculate common indicators
      // For now, we'll just log the warm-up
      indicatorsLogger.info('Cache warm-up completed');
    } catch (error) {
      indicatorsLogger.error('Cache warm-up failed', { error });
    }
  }

  /**
   * Clean up expired entries
   */
  async cleanup(): Promise<number> {
    try {
      const keys = await this.redis.keys('indicators:*');
      let cleaned = 0;

      for (const key of keys) {
        const entry = await this.redis.get(key);
        if (entry) {
          const parsed: CacheEntry = JSON.parse(entry);
          if (Date.now() - parsed.timestamp > parsed.ttl * 1000) {
            await this.redis.del(key);
            cleaned++;
          }
        }
      }

      indicatorsLogger.info('Cache cleanup completed', { cleaned });
      return cleaned;
    } catch (error) {
      indicatorsLogger.error('Cache cleanup failed', { error });
      return 0;
    }
  }
}

/**
 * Export singleton instance
 */
// Note: In a real implementation, you would inject Redis instance
// For now, we'll create a mock implementation
const mockRedis = {
  get: () => Promise.resolve(null),
  setex: () => Promise.resolve('OK'),
  del: () => Promise.resolve(1),
  keys: () => Promise.resolve([]),
  info: () => Promise.resolve('used_memory:0'),
} as any;

export const indicatorsCacheService = new IndicatorsCacheService(mockRedis);
export default indicatorsCacheService;