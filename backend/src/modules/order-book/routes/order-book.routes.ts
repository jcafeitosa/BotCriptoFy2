// Order Book Routes - Advanced Market Microstructure Analysis
/**
 * Order Book Routes
 * REST API endpoints for advanced order book analysis
 *
 * Modules:
 * - Order Book Snapshots (Level 1 & Full Depth)
 * - Analytics & Metrics
 * - Liquidity Heatmaps
 * - Imbalance Detection
 * - Pulse Indicators
 * - Footprint Charts
 * - SuperDOM Interface
 * - Market Microstructure
 * - Large Order Detection
 * - Price Impact Analysis
 * - Multi-Exchange Aggregation
 */

import { Elysia, t } from 'elysia';
import { OrderBookSnapshotService } from '../services/order-book-snapshot.service';
import { OrderBookAnalyticsService } from '../services/order-book-analytics.service';
import { LiquidityHeatmapService } from '../services/liquidity-heatmap.service';
import { OrderBookImbalanceService } from '../services/order-book-imbalance.service';
import { LargeOrderDetectionService } from '../services/large-order-detection.service';
import { PriceImpactService } from '../services/price-impact.service';
import { OrderBookCacheService } from '../services/order-book-cache.service';
import logger from '@/utils/logger';
import { BadRequestError } from '@/utils/errors';
import type {
  OrderBookSnapshot,
  OrderBookLevel1,
  OrderBookAnalytics,
  LiquidityHeatmap,
  LiquidityZone,
  OrderBookImbalance,
  LargeOrder,
  SpoofingEvent,
  PriceImpactEstimate,
  LiquidityScore,
} from '../types/order-book.types';

// Rate limiting using Elysia patterns
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const RATE_LIMIT_MAX = 100;
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute

const rateLimitMiddleware = new Elysia({ name: 'rate-limit' })
  .derive(({ request }) => {
    const ip = request.headers.get('x-forwarded-for') || 
               request.headers.get('x-real-ip') || 
               'unknown';
    
    const now = Date.now();
    const key = ip;
    const current = rateLimitMap.get(key);
    
    if (!current || now > current.resetTime) {
      rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW });
      return { rateLimitOk: true };
    }
    
    if (current.count >= RATE_LIMIT_MAX) {
      return { rateLimitOk: false };
    }
    
    current.count++;
    return { rateLimitOk: true };
  })
  .onBeforeHandle(({ rateLimitOk, set }) => {
    if (!rateLimitOk) {
      set.status = 429;
      set.headers['Retry-After'] = '60';
      return {
        error: 'Too many requests',
        message: 'Rate limit exceeded. Please try again later.',
        retryAfter: 60
      };
    }
  });

export const orderBookRoutes = new Elysia({ prefix: '/order-book' })
  .use(rateLimitMiddleware)
  /**
   * =================================================================
   * ORDER BOOK SNAPSHOTS
   * =================================================================
   */
  .get(
    '/snapshot',
    async ({ query }) => {
      try {
        logger.info('Fetching order book snapshot', { 
          exchangeId: query.exchangeId, 
          symbol: query.symbol,
          limit: query.limit 
        });

        // Check cache first
        const cached = await OrderBookCacheService.getCachedSnapshot(
          query.exchangeId, 
          query.symbol
        );
        
        if (cached) {
          logger.debug('Returning cached snapshot');
          return cached;
        }

        // Fetch from exchange
        const snapshot = await OrderBookSnapshotService.fetchAndStore({
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          limit: query.limit ? Number(query.limit) : undefined,
        });

        // Cache the result
        await OrderBookCacheService.cacheSnapshot(
          query.exchangeId,
          query.symbol,
          snapshot
        );

        return snapshot;
      } catch (error) {
        logger.error('Failed to fetch order book snapshot', {
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to fetch order book snapshot');
      }
    },
    {
      query: t.Object({
        exchangeId: t.String({ 
          description: 'Exchange ID (e.g., binance, coinbase)',
          minLength: 1,
          maxLength: 50
        }),
        symbol: t.String({ 
          description: 'Trading pair (e.g., BTC/USDT)',
          minLength: 3,
          maxLength: 20,
          pattern: '^[A-Z0-9]+/[A-Z0-9]+$'
        }),
        limit: t.Optional(t.Number({ 
          description: 'Number of levels (default: 20)', 
          minimum: 1, 
          maximum: 100 
        })),
      }),
      detail: {
        summary: 'Get order book snapshot',
        description: 'Fetch and store a full order book snapshot from exchange',
        tags: ['Order Book - Snapshots'],
      },
    }
  )

  .get(
    '/level1',
    async ({ query }: any) => {
      logger.info('Fetching Level 1 order book', query);
      const level1 = await OrderBookSnapshotService.getLatestLevel1(query.exchangeId, query.symbol);
      return level1;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
      }),
      detail: {
        summary: 'Get Level 1 (Top of Book)',
        description: 'Get latest best bid/ask prices and sizes',
        tags: ['Order Book - Snapshots'],
      },
    }
  )

  .get(
    '/historical',
    async ({ query }: any) => {
      logger.info('Fetching historical snapshots', query);
      const snapshots = await OrderBookSnapshotService.getHistoricalSnapshots({
        exchangeId: query.exchangeId,
        symbol: query.symbol,
        startTime: new Date(query.startTime),
        endTime: new Date(query.endTime),
        limit: query.limit,
      });
      return snapshots;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
        startTime: t.String({ description: 'ISO 8601 timestamp' }),
        endTime: t.String({ description: 'ISO 8601 timestamp' }),
        limit: t.Optional(t.Number({ default: 100 })),
      }),
      detail: {
        summary: 'Get historical snapshots',
        description: 'Retrieve order book snapshots for a time range',
        tags: ['Order Book - Snapshots'],
      },
    }
  )

  .get(
    '/statistics',
    async ({ query }: any) => {
      logger.info('Calculating snapshot statistics', query);
      const stats = await OrderBookSnapshotService.getSnapshotStatistics(
        query.exchangeId,
        query.symbol,
        new Date(query.startTime),
        new Date(query.endTime)
      );
      return stats;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
        startTime: t.String({ description: 'ISO 8601 timestamp' }),
        endTime: t.String({ description: 'ISO 8601 timestamp' }),
      }),
      detail: {
        summary: 'Get snapshot statistics',
        description: 'Calculate aggregated statistics (avg spread, depth, imbalance) for a period',
        tags: ['Order Book - Snapshots'],
      },
    }
  )

  /**
   * =================================================================
   * ANALYTICS & METRICS
   * =================================================================
   */
  .get(
    '/analytics',
    async ({ query }) => {
      try {
        logger.info('Calculating order book analytics', { 
          exchangeId: query.exchangeId, 
          symbol: query.symbol,
          limit: query.limit 
        });

        // Check cache first
        const cached = await OrderBookCacheService.getCachedAnalytics(
          query.exchangeId, 
          query.symbol
        );
        
        if (cached) {
          logger.debug('Returning cached analytics');
          return cached;
        }

        // Calculate analytics
        const analytics = await OrderBookAnalyticsService.analyzeAndStore(
          query.exchangeId,
          query.symbol
        );

        // Cache the result
        await OrderBookCacheService.cacheAnalytics(
          query.exchangeId,
          query.symbol,
          analytics
        );

        return analytics;
      } catch (error) {
        logger.error('Failed to calculate order book analytics', {
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to calculate order book analytics');
      }
    },
    {
      query: t.Object({
        exchangeId: t.String({ 
          description: 'Exchange ID',
          minLength: 1,
          maxLength: 50
        }),
        symbol: t.String({ 
          description: 'Trading pair',
          minLength: 3,
          maxLength: 20,
          pattern: '^[A-Z0-9]+/[A-Z0-9]+$'
        }),
        limit: t.Optional(t.Number({ 
          description: 'Number of levels to analyze',
          minimum: 5,
          maximum: 200,
          default: 20 
        })),
      }),
      detail: {
        summary: 'Calculate order book analytics',
        description: 'Get comprehensive order book metrics and analytics',
        tags: ['Order Book - Analytics'],
      },
    }
  )

  /**
   * =================================================================
   * LIQUIDITY HEATMAP
   * =================================================================
   */
  .get(
    '/heatmap',
    async ({ query }: any) => {
      logger.info('Generating liquidity heatmap', query);
      const snapshot = await OrderBookSnapshotService.getLatestSnapshot(query.exchangeId, query.symbol);
      if (!snapshot) {
        throw new BadRequestError('No order book snapshot found');
      }
      const heatmap = await LiquidityHeatmapService.generateHeatmapPoints(snapshot);
      return heatmap;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
        timeframe: t.Optional(t.String({ description: 'Timeframe (e.g., 1h, 4h, 1d)', default: '1h' })),
        priceRange: t.Optional(t.Number({ description: 'Price range % around current price', default: 5 })),
        resolution: t.Optional(t.Number({ description: 'Number of price levels', default: 50 })),
      }),
      detail: {
        summary: 'Generate liquidity heatmap',
        description: 'Create a visual heatmap of liquidity distribution over time and price',
        tags: ['Order Book - Liquidity'],
      },
    }
  )

  .get(
    '/liquidity/zones',
    async ({ query }: any) => {
      logger.info('Detecting liquidity zones', query);
      // First get heatmap data
      const snapshot = await OrderBookSnapshotService.getLatestSnapshot(query.exchangeId, query.symbol);
      if (!snapshot) {
        throw new BadRequestError('No order book snapshot found');
      }
      const heatmap = await LiquidityHeatmapService.generateHeatmapPoints(snapshot);
      const heatmapData: LiquidityHeatmap = {
        exchangeId: query.exchangeId,
        symbol: query.symbol,
        startTime: new Date(),
        endTime: new Date(),
        data: [heatmap],
        minPrice: Math.min(...heatmap.map(p => p.priceLevel)),
        maxPrice: Math.max(...heatmap.map(p => p.priceLevel)),
        minIntensity: Math.min(...heatmap.map(p => p.intensity)),
        maxIntensity: Math.max(...heatmap.map(p => p.intensity)),
      };
      const zones = await LiquidityHeatmapService.detectLiquidityZones(heatmapData);
      return zones;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
        limit: t.Optional(t.Number({ default: 20 })),
      }),
      detail: {
        summary: 'Detect liquidity zones',
        description: 'Identify areas of concentrated liquidity (support/resistance)',
        tags: ['Order Book - Liquidity'],
      },
    }
  )

  /**
   * =================================================================
   * IMBALANCE DETECTION
   * =================================================================
   */
  .get(
    '/imbalance',
    async ({ query }) => {
      try {
        logger.info('Calculating order book imbalance', { 
          exchangeId: query.exchangeId, 
          symbol: query.symbol,
          depth: query.depth 
        });

        const imbalance = await OrderBookImbalanceService.analyzeAndStore(
          query.exchangeId,
          query.symbol,
          query.depth ? Number(query.depth) : 10
        );

        return imbalance;
      } catch (error) {
        logger.error('Failed to calculate order book imbalance', {
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to calculate order book imbalance');
      }
    },
    {
      query: t.Object({
        exchangeId: t.String({ 
          description: 'Exchange ID',
          minLength: 1,
          maxLength: 50
        }),
        symbol: t.String({ 
          description: 'Trading pair',
          minLength: 3,
          maxLength: 20,
          pattern: '^[A-Z0-9]+/[A-Z0-9]+$'
        }),
        depth: t.Optional(t.Number({ 
          description: 'Number of levels to analyze', 
          minimum: 5,
          maximum: 100,
          default: 10 
        })),
      }),
      detail: {
        summary: 'Calculate order book imbalance',
        description: 'Measure buy/sell pressure through bid/ask imbalance',
        tags: ['Order Book - Imbalance'],
      },
    }
  )

  .get(
    '/imbalance/stream',
    async ({ query }: any) => {
      logger.info('Streaming imbalance history', query);
      const history = await OrderBookImbalanceService.getImbalanceHistory(
        query.exchangeId,
        query.symbol,
        new Date(query.startTime),
        new Date(query.endTime),
        query.limit ? Number(query.limit) : 100
      );
      return history;
    },
    {
      query: t.Object({
        exchangeId: t.String(),
        symbol: t.String(),
        startTime: t.String(),
        endTime: t.String(),
        limit: t.Optional(t.Number({ default: 100 })),
      }),
      detail: {
        summary: 'Get imbalance history',
        description: 'Retrieve historical order book imbalance data',
        tags: ['Order Book - Imbalance'],
      },
    }
  )

  /**
   * =================================================================
   * PULSE INDICATOR
   * =================================================================
   */
  .get(
    '/health',
    async () => {
      try {
        const cacheStats = await OrderBookCacheService.getCacheStats();
        
        return {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          cache: cacheStats,
          services: {
            snapshot: 'active',
            analytics: 'active',
            heatmap: 'active',
            imbalance: 'active',
            largeOrders: 'active',
            priceImpact: 'active',
          },
        };
      } catch (error) {
        logger.error('Health check failed', {
          error: error instanceof Error ? error.message : String(error),
        });
        return {
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
    {
      detail: {
        summary: 'Health check',
        description: 'Check the health status of order book services',
        tags: ['Order Book - Health'],
      },
    }
  )





  /**
   * =================================================================
   * LARGE ORDER DETECTION
   * =================================================================
   */
  .get(
    '/large-orders',
    async ({ query }) => {
      try {
        logger.info('Detecting large orders', { 
          exchangeId: query.exchangeId, 
          symbol: query.symbol,
          minSize: query.minSize,
          lookback: query.lookback 
        });

        const result = await LargeOrderDetectionService.analyzeAndStore(
          query.exchangeId,
          query.symbol,
          query.minSize ? Number(query.minSize) : 100000
        );

        return result;
      } catch (error) {
        logger.error('Failed to detect large orders', {
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to detect large orders');
      }
    },
    {
      query: t.Object({
        exchangeId: t.String({ 
          description: 'Exchange ID',
          minLength: 1,
          maxLength: 50
        }),
        symbol: t.String({ 
          description: 'Trading pair',
          minLength: 3,
          maxLength: 20,
          pattern: '^[A-Z0-9]+/[A-Z0-9]+$'
        }),
        minSize: t.Optional(t.Number({ 
          description: 'Minimum order size (USD)', 
          minimum: 1000,
          maximum: 10000000,
          default: 100000 
        })),
        lookback: t.Optional(t.Number({ 
          description: 'Lookback period (minutes)', 
          minimum: 1,
          maximum: 1440,
          default: 60 
        })),
      }),
      detail: {
        summary: 'Detect large orders',
        description: 'Identify institutional-sized orders and walls',
        tags: ['Order Book - Detection'],
      },
    }
  )


  /**
   * =================================================================
   * PRICE IMPACT ANALYSIS
   * =================================================================
   */
  .get(
    '/price-impact',
    async ({ query }) => {
      try {
        logger.info('Estimating price impact', { 
          exchangeId: query.exchangeId, 
          symbol: query.symbol,
          side: query.side,
          size: query.size 
        });

        const result = await PriceImpactService.analyzeAndStore(
          query.exchangeId,
          query.symbol,
          query.side as 'buy' | 'sell',
          query.size ? Number(query.size) : 1000
        );

        return result;
      } catch (error) {
        logger.error('Failed to estimate price impact', {
          exchangeId: query.exchangeId,
          symbol: query.symbol,
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to estimate price impact');
      }
    },
    {
      query: t.Object({
        exchangeId: t.String({ 
          description: 'Exchange ID',
          minLength: 1,
          maxLength: 50
        }),
        symbol: t.String({ 
          description: 'Trading pair',
          minLength: 3,
          maxLength: 20,
          pattern: '^[A-Z0-9]+/[A-Z0-9]+$'
        }),
        side: t.Union([t.Literal('buy'), t.Literal('sell')], { 
          description: 'Order side' 
        }),
        size: t.Number({ 
          description: 'Order size in base currency',
          minimum: 0.001,
          maximum: 1000000
        }),
      }),
      detail: {
        summary: 'Estimate price impact',
        description: 'Calculate expected price impact and slippage for a given order size',
        tags: ['Order Book - Price Impact'],
      },
    }
  )


  /**
   * =================================================================
   * CACHE MANAGEMENT
   * =================================================================
   */
  .post(
    '/cache/clear',
    async ({ query }) => {
      try {
        if (query.exchangeId && query.symbol) {
          await OrderBookCacheService.invalidateCache(query.exchangeId, query.symbol);
          return { message: 'Cache cleared for specific exchange/symbol' };
        } else {
          await OrderBookCacheService.clearAllCache();
          return { message: 'All cache cleared' };
        }
      } catch (error) {
        logger.error('Failed to clear cache', {
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to clear cache');
      }
    },
    {
      query: t.Object({
        exchangeId: t.Optional(t.String({ description: 'Exchange ID to clear cache for' })),
        symbol: t.Optional(t.String({ description: 'Symbol to clear cache for' })),
      }),
      detail: {
        summary: 'Clear cache',
        description: 'Clear order book cache for specific exchange/symbol or all',
        tags: ['Order Book - Cache'],
      },
    }
  )

  .get(
    '/cache/stats',
    async () => {
      try {
        const stats = await OrderBookCacheService.getCacheStats();
        return stats;
      } catch (error) {
        logger.error('Failed to get cache stats', {
          error: error instanceof Error ? error.message : String(error),
        });
        throw new BadRequestError('Failed to get cache stats');
      }
    },
    {
      detail: {
        summary: 'Get cache statistics',
        description: 'Get order book cache statistics and performance metrics',
        tags: ['Order Book - Cache'],
      },
    }
  );
