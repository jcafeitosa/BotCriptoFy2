/**
 * Order Book Module Tests
 * Comprehensive test suite for order book functionality
 */

import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { OrderBookSnapshotService } from '../services/order-book-snapshot.service';
import { OrderBookAnalyticsService } from '../services/order-book-analytics.service';
import { LiquidityHeatmapService } from '../services/liquidity-heatmap.service';
import { OrderBookImbalanceService } from '../services/order-book-imbalance.service';
import { LargeOrderDetectionService } from '../services/large-order-detection.service';
import { PriceImpactService } from '../services/price-impact.service';
import { OrderBookCacheService } from '../services/order-book-cache.service';

describe('Order Book Module', () => {
  const testExchangeId = 'binance';
  const testSymbol = 'BTC/USDT';

  beforeAll(async () => {
    // Initialize cache service
    OrderBookCacheService.initialize();
  });

  afterAll(async () => {
    // Cleanup
    await OrderBookCacheService.clearAllCache();
  });

  describe('OrderBookSnapshotService', () => {
    it('should fetch order book snapshot from exchange', async () => {
      const snapshot = await OrderBookSnapshotService.fetchFromExchange({
        exchangeId: testExchangeId,
        symbol: testSymbol,
        limit: 20,
      });

      expect(snapshot).toBeDefined();
      expect(snapshot.exchangeId).toBe(testExchangeId);
      expect(snapshot.symbol).toBe(testSymbol);
      expect(snapshot.bids).toBeInstanceOf(Array);
      expect(snapshot.asks).toBeInstanceOf(Array);
      expect(snapshot.bids.length).toBeGreaterThan(0);
      expect(snapshot.asks.length).toBeGreaterThan(0);
      expect(snapshot.bestBid).toBeGreaterThan(0);
      expect(snapshot.bestAsk).toBeGreaterThan(0);
      expect(snapshot.spread).toBeGreaterThan(0);
    });

    it('should store and retrieve snapshot', async () => {
      const snapshot = await OrderBookSnapshotService.fetchFromExchange({
        exchangeId: testExchangeId,
        symbol: testSymbol,
        limit: 20,
      });

      await OrderBookSnapshotService.storeSnapshot(snapshot);

      const retrieved = await OrderBookSnapshotService.getLatestSnapshot(
        testExchangeId,
        testSymbol
      );

      expect(retrieved).toBeDefined();
      expect(retrieved?.exchangeId).toBe(testExchangeId);
      expect(retrieved?.symbol).toBe(testSymbol);
    });

    it('should generate delta between snapshots', () => {
      const oldSnapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [{ price: 50000, amount: 1 }],
        asks: [{ price: 50001, amount: 1 }],
      };

      const newSnapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [{ price: 50000, amount: 2 }],
        asks: [{ price: 50001, amount: 1 }],
      };

      const delta = OrderBookSnapshotService.generateDelta(oldSnapshot, newSnapshot);

      expect(delta).toBeDefined();
      expect(delta.exchangeId).toBe(testExchangeId);
      expect(delta.symbol).toBe(testSymbol);
      expect(delta.bidChanges).toBeInstanceOf(Array);
      expect(delta.askChanges).toBeInstanceOf(Array);
    });
  });

  describe('OrderBookAnalyticsService', () => {
    it('should analyze order book depth', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
          { price: 49998, amount: 3 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
          { price: 50003, amount: 3 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const depth = OrderBookAnalyticsService.analyzeDepth(snapshot);

      expect(depth).toBeDefined();
      expect(depth.depth5).toBeDefined();
      expect(depth.depth10).toBeDefined();
      expect(depth.depth20).toBeDefined();
      expect(depth.depth50).toBeDefined();
      expect(depth.depth100).toBeDefined();
    });

    it('should analyze spread metrics', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [{ price: 50000, amount: 1 }],
        asks: [{ price: 50001, amount: 1 }],
        bestBid: 50000,
        bestAsk: 50001,
      };

      const spread = OrderBookAnalyticsService.analyzeSpread(snapshot);

      expect(spread).toBeDefined();
      expect(spread.absolute).toBe(1);
      expect(spread.percent).toBeGreaterThan(0);
      expect(spread.bps).toBeGreaterThan(0);
      expect(spread.midPrice).toBe(50000.5);
    });

    it('should calculate liquidity score', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
        totalDepth: 1000000,
      };

      const score = OrderBookAnalyticsService.calculateLiquidityScore(snapshot);

      expect(score).toBeDefined();
      expect(score.exchangeId).toBe(testExchangeId);
      expect(score.symbol).toBe(testSymbol);
      expect(score.score).toBeGreaterThanOrEqual(0);
      expect(score.score).toBeLessThanOrEqual(100);
      expect(score.regime).toMatch(/^(abundant|normal|scarce|crisis)$/);
    });
  });

  describe('LiquidityHeatmapService', () => {
    it('should generate heatmap points', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
        ],
      };

      const points = LiquidityHeatmapService.generateHeatmapPoints(snapshot);

      expect(points).toBeInstanceOf(Array);
      expect(points.length).toBeGreaterThan(0);
      expect(points[0]).toHaveProperty('exchangeId');
      expect(points[0]).toHaveProperty('symbol');
      expect(points[0]).toHaveProperty('priceLevel');
      expect(points[0]).toHaveProperty('intensity');
    });
  });

  describe('OrderBookImbalanceService', () => {
    it('should calculate order book imbalance', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const imbalance = OrderBookImbalanceService.calculateImbalance(snapshot);

      expect(imbalance).toBeDefined();
      expect(imbalance.exchangeId).toBe(testExchangeId);
      expect(imbalance.symbol).toBe(testSymbol);
      expect(imbalance.imbalance5).toBeDefined();
      expect(imbalance.imbalance10).toBeDefined();
      expect(imbalance.imbalance20).toBeDefined();
      expect(imbalance.imbalance50).toBeDefined();
      expect(imbalance.volumeImbalance).toBeDefined();
      expect(imbalance.pressureScore).toBeDefined();
    });
  });

  describe('LargeOrderDetectionService', () => {
    it('should detect large orders', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 100 }, // Large order
          { price: 49999, amount: 1 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 1 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const largeOrders = LargeOrderDetectionService.detectLargeOrders(snapshot, 100000);

      expect(largeOrders).toBeInstanceOf(Array);
      // The large order should be detected
      expect(largeOrders.length).toBeGreaterThan(0);
      expect(largeOrders[0]).toHaveProperty('side');
      expect(largeOrders[0]).toHaveProperty('priceLevel');
      expect(largeOrders[0]).toHaveProperty('visibleSize');
      expect(largeOrders[0]).toHaveProperty('icebergProbability');
    });

    it('should detect spoofing events', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 100 },
          { price: 49999, amount: 100 },
          { price: 49998, amount: 100 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 1 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const spoofingEvents = LargeOrderDetectionService.detectSpoofing(snapshot);

      expect(spoofingEvents).toBeInstanceOf(Array);
      // Should detect layering pattern
      expect(spoofingEvents.length).toBeGreaterThan(0);
      expect(spoofingEvents[0]).toHaveProperty('side');
      expect(spoofingEvents[0]).toHaveProperty('spoofingType');
      expect(spoofingEvents[0]).toHaveProperty('confidenceScore');
    });
  });

  describe('PriceImpactService', () => {
    it('should estimate price impact', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const impact = PriceImpactService.estimatePriceImpact(snapshot, 'buy', 1);

      expect(impact).toBeDefined();
      expect(impact.exchangeId).toBe(testExchangeId);
      expect(impact.symbol).toBe(testSymbol);
      expect(impact.impact1k).toBeDefined();
      expect(impact.impact10k).toBeDefined();
      expect(impact.impact100k).toBeDefined();
      expect(impact.liquidityScore).toBeDefined();
    });

    it('should calculate liquidity score', () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [
          { price: 50000, amount: 1 },
          { price: 49999, amount: 2 },
        ],
        asks: [
          { price: 50001, amount: 1 },
          { price: 50002, amount: 2 },
        ],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      const score = PriceImpactService.calculateLiquidityScore(snapshot);

      expect(score).toBeDefined();
      expect(score.exchangeId).toBe(testExchangeId);
      expect(score.symbol).toBe(testSymbol);
      expect(score.score).toBeGreaterThanOrEqual(0);
      expect(score.score).toBeLessThanOrEqual(100);
      expect(score.regime).toMatch(/^(abundant|normal|scarce|crisis)$/);
    });
  });

  describe('OrderBookCacheService', () => {
    it('should cache and retrieve snapshot', async () => {
      const snapshot = {
        exchangeId: testExchangeId,
        symbol: testSymbol,
        timestamp: new Date(),
        bids: [{ price: 50000, amount: 1 }],
        asks: [{ price: 50001, amount: 1 }],
        bestBid: 50000,
        bestAsk: 50001,
        midPrice: 50000.5,
      };

      await OrderBookCacheService.cacheSnapshot(testExchangeId, testSymbol, snapshot);
      const retrieved = await OrderBookCacheService.getCachedSnapshot(testExchangeId, testSymbol);

      expect(retrieved).toBeDefined();
      expect(retrieved?.exchangeId).toBe(testExchangeId);
      expect(retrieved?.symbol).toBe(testSymbol);
    });

    it('should get cache statistics', async () => {
      const stats = await OrderBookCacheService.getCacheStats();

      expect(stats).toBeDefined();
      expect(stats).toHaveProperty('totalKeys');
      expect(stats).toHaveProperty('memoryUsage');
      expect(stats).toHaveProperty('hitRate');
      expect(typeof stats.totalKeys).toBe('number');
      expect(typeof stats.memoryUsage).toBe('string');
      expect(typeof stats.hitRate).toBe('number');
    });
  });
});