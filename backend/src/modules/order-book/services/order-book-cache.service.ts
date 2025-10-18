/**
 * Order Book Cache Service
 * Redis-based caching for order book data
 * 
 * Features:
 * - Multi-level caching strategy
 * - TTL management
 * - Cache invalidation
 * - Memory optimization
 */

import Redis from 'ioredis';
import logger from '@/utils/logger';
import type { OrderBookSnapshot, OrderBookLevel1 } from '../types/order-book.types';

export class OrderBookCacheService {
  private static redis: Redis;
  private static readonly CACHE_PREFIX = 'orderbook:';
  private static readonly DEFAULT_TTL = 60; // 60 seconds
  private static readonly SNAPSHOT_TTL = 30; // 30 seconds for snapshots
  private static readonly LEVEL1_TTL = 5; // 5 seconds for level1

  static initialize(redisUrl: string = process.env.REDIS_URL || 'redis://localhost:6379') {
    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    this.redis.on('error', (error) => {
      logger.error('Redis connection error', { error: error.message });
    });

    this.redis.on('connect', () => {
      logger.info('Redis connected for order book caching');
    });
  }

  /**
   * Cache order book snapshot
   */
  static async cacheSnapshot(
    exchangeId: string,
    symbol: string,
    snapshot: OrderBookSnapshot,
    ttl: number = this.SNAPSHOT_TTL
  ): Promise<void> {
    if (!this.redis) {
      logger.warn('Redis not initialized, skipping cache');
      return;
    }

    try {
      const key = `${this.CACHE_PREFIX}snapshot:${exchangeId}:${symbol}`;
      await this.redis.setex(key, ttl, JSON.stringify(snapshot));
      
      logger.debug('Cached order book snapshot', {
        exchangeId,
        symbol,
        ttl,
      });
    } catch (error) {
      logger.error('Failed to cache snapshot', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Get cached order book snapshot
   */
  static async getCachedSnapshot(
    exchangeId: string,
    symbol: string
  ): Promise<OrderBookSnapshot | null> {
    if (!this.redis) return null;

    try {
      const key = `${this.CACHE_PREFIX}snapshot:${exchangeId}:${symbol}`;
      const cached = await this.redis.get(key);
      
      if (!cached) return null;

      const snapshot = JSON.parse(cached) as OrderBookSnapshot;
      
      // Convert timestamp back to Date object
      snapshot.timestamp = new Date(snapshot.timestamp);
      if (snapshot.createdAt) {
        snapshot.createdAt = new Date(snapshot.createdAt);
      }

      logger.debug('Retrieved cached snapshot', {
        exchangeId,
        symbol,
      });

      return snapshot;
    } catch (error) {
      logger.error('Failed to get cached snapshot', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Cache Level 1 data
   */
  static async cacheLevel1(
    exchangeId: string,
    symbol: string,
    level1: OrderBookLevel1,
    ttl: number = this.LEVEL1_TTL
  ): Promise<void> {
    if (!this.redis) return;

    try {
      const key = `${this.CACHE_PREFIX}level1:${exchangeId}:${symbol}`;
      await this.redis.setex(key, ttl, JSON.stringify(level1));
      
      logger.debug('Cached Level 1 data', {
        exchangeId,
        symbol,
        ttl,
      });
    } catch (error) {
      logger.error('Failed to cache Level 1', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Get cached Level 1 data
   */
  static async getCachedLevel1(
    exchangeId: string,
    symbol: string
  ): Promise<OrderBookLevel1 | null> {
    if (!this.redis) return null;

    try {
      const key = `${this.CACHE_PREFIX}level1:${exchangeId}:${symbol}`;
      const cached = await this.redis.get(key);
      
      if (!cached) return null;

      const level1 = JSON.parse(cached) as OrderBookLevel1;
      
      // Convert timestamp back to Date object
      level1.timestamp = new Date(level1.timestamp);
      if (level1.createdAt) {
        level1.createdAt = new Date(level1.createdAt);
      }

      return level1;
    } catch (error) {
      logger.error('Failed to get cached Level 1', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Cache analytics data
   */
  static async cacheAnalytics(
    exchangeId: string,
    symbol: string,
    analytics: any,
    ttl: number = this.DEFAULT_TTL
  ): Promise<void> {
    if (!this.redis) return;

    try {
      const key = `${this.CACHE_PREFIX}analytics:${exchangeId}:${symbol}`;
      await this.redis.setex(key, ttl, JSON.stringify(analytics));
      
      logger.debug('Cached analytics data', {
        exchangeId,
        symbol,
        ttl,
      });
    } catch (error) {
      logger.error('Failed to cache analytics', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Get cached analytics data
   */
  static async getCachedAnalytics(
    exchangeId: string,
    symbol: string
  ): Promise<any | null> {
    if (!this.redis) return null;

    try {
      const key = `${this.CACHE_PREFIX}analytics:${exchangeId}:${symbol}`;
      const cached = await this.redis.get(key);
      
      if (!cached) return null;

      return JSON.parse(cached);
    } catch (error) {
      logger.error('Failed to get cached analytics', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  /**
   * Invalidate cache for specific exchange/symbol
   */
  static async invalidateCache(
    exchangeId: string,
    symbol: string
  ): Promise<void> {
    if (!this.redis) return;

    try {
      const pattern = `${this.CACHE_PREFIX}*:${exchangeId}:${symbol}`;
      const keys = await this.redis.keys(pattern);
      
      if (keys.length > 0) {
        await this.redis.del(...keys);
        logger.info('Invalidated cache', {
          exchangeId,
          symbol,
          keysDeleted: keys.length,
        });
      }
    } catch (error) {
      logger.error('Failed to invalidate cache', {
        exchangeId,
        symbol,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Clear all order book cache
   */
  static async clearAllCache(): Promise<void> {
    if (!this.redis) return;

    try {
      const pattern = `${this.CACHE_PREFIX}*`;
      const keys = await this.redis.keys(pattern);
      
      if (keys.length > 0) {
        await this.redis.del(...keys);
        logger.info('Cleared all order book cache', {
          keysDeleted: keys.length,
        });
      }
    } catch (error) {
      logger.error('Failed to clear cache', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Get cache statistics
   */
  static async getCacheStats(): Promise<{
    totalKeys: number;
    memoryUsage: string;
    hitRate: number;
  }> {
    if (!this.redis) {
      return { totalKeys: 0, memoryUsage: '0B', hitRate: 0 };
    }

    try {
      const pattern = `${this.CACHE_PREFIX}*`;
      const keys = await this.redis.keys(pattern);
      
      const info = await this.redis.info('memory');
      const memoryMatch = info.match(/used_memory_human:([^\r\n]+)/);
      const memoryUsage = memoryMatch ? memoryMatch[1] : '0B';

      // Calculate hit rate (simplified)
      const stats = await this.redis.info('stats');
      const hitsMatch = stats.match(/keyspace_hits:(\d+)/);
      const missesMatch = stats.match(/keyspace_misses:(\d+)/);
      
      const hits = hitsMatch ? parseInt(hitsMatch[1]) : 0;
      const misses = missesMatch ? parseInt(missesMatch[1]) : 0;
      const hitRate = hits + misses > 0 ? (hits / (hits + misses)) * 100 : 0;

      return {
        totalKeys: keys.length,
        memoryUsage,
        hitRate: Math.round(hitRate * 100) / 100,
      };
    } catch (error) {
      logger.error('Failed to get cache stats', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { totalKeys: 0, memoryUsage: '0B', hitRate: 0 };
    }
  }
}