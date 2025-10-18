/**
 * Large Order Detection Service
 * Advanced detection of iceberg orders and large institutional orders
 * 
 * Features:
 * - Iceberg order detection
 * - Spoofing detection
 * - Large order classification
 * - Market impact estimation
 */

import { db } from '@/db';
import { eq, and, desc, gte, lte, sql } from 'drizzle-orm';
import { largeOrdersDetected, spoofingEvents, orderBookSnapshots } from '../schema/order-book.schema';
import { OrderBookSnapshotService } from './order-book-snapshot.service';
import logger from '@/utils/logger';
import { BadRequestError } from '@/utils/errors';
import type {
  OrderBookSnapshot,
  LargeOrder,
  SpoofingEvent,
} from '../types/order-book.types';

export class LargeOrderDetectionService {
  /**
   * Detect large orders in order book snapshot
   */
  static detectLargeOrders(
    snapshot: OrderBookSnapshot,
    minSizeUSD: number = 100000,
    lookbackMinutes: number = 60
  ): LargeOrder[] {
    const largeOrders: LargeOrder[] = [];
    const currentPrice = snapshot.midPrice || ((snapshot.bestBid || 0) + (snapshot.bestAsk || 0)) / 2;

    // Analyze bids for large orders
    snapshot.bids.forEach((level) => {
      const sizeUSD = level.price * level.amount;
      
      if (sizeUSD >= minSizeUSD) {
        const icebergProbability = this.calculateIcebergProbability(level, snapshot, 'bid');
        const potentialImpact = this.calculatePotentialImpact(level, snapshot, 'bid');
        const orderType = this.classifyOrderType(level, snapshot, 'bid', icebergProbability);

        largeOrders.push({
          exchangeId: snapshot.exchangeId,
          symbol: snapshot.symbol,
          timestamp: snapshot.timestamp,
          side: 'bid',
          priceLevel: level.price,
          visibleSize: level.amount,
          estimatedTotalSize: this.estimateTotalSize(level, icebergProbability),
          icebergProbability,
          orderType,
          potentialImpact,
          status: 'active',
          filledSize: 0,
        });
      }
    });

    // Analyze asks for large orders
    snapshot.asks.forEach((level) => {
      const sizeUSD = level.price * level.amount;
      
      if (sizeUSD >= minSizeUSD) {
        const icebergProbability = this.calculateIcebergProbability(level, snapshot, 'ask');
        const potentialImpact = this.calculatePotentialImpact(level, snapshot, 'ask');
        const orderType = this.classifyOrderType(level, snapshot, 'ask', icebergProbability);

        largeOrders.push({
          exchangeId: snapshot.exchangeId,
          symbol: snapshot.symbol,
          timestamp: snapshot.timestamp,
          side: 'ask',
          priceLevel: level.price,
          visibleSize: level.amount,
          estimatedTotalSize: this.estimateTotalSize(level, icebergProbability),
          icebergProbability,
          orderType,
          potentialImpact,
          status: 'active',
          filledSize: 0,
        });
      }
    });

    logger.info('Detected large orders', {
      exchangeId: snapshot.exchangeId,
      symbol: snapshot.symbol,
      count: largeOrders.length,
      minSizeUSD,
    });

    return largeOrders;
  }

  /**
   * Calculate iceberg probability based on order characteristics
   */
  private static calculateIcebergProbability(
    level: any,
    snapshot: OrderBookSnapshot,
    side: 'bid' | 'ask'
  ): number {
    const sizeUSD = level.price * level.amount;
    const midPrice = snapshot.midPrice || ((snapshot.bestBid || 0) + (snapshot.bestAsk || 0)) / 2;
    
    // Factors that increase iceberg probability
    let probability = 0;

    // 1. Size factor (larger orders more likely to be icebergs)
    if (sizeUSD > 1000000) probability += 30;
    else if (sizeUSD > 500000) probability += 20;
    else if (sizeUSD > 100000) probability += 10;

    // 2. Price proximity to mid (closer to mid = more likely iceberg)
    const priceDistance = Math.abs(level.price - midPrice) / midPrice;
    if (priceDistance < 0.001) probability += 25; // Within 0.1%
    else if (priceDistance < 0.005) probability += 15; // Within 0.5%
    else if (priceDistance < 0.01) probability += 5; // Within 1%

    // 3. Order size relative to average
    const avgSize = this.calculateAverageOrderSize(snapshot, side);
    if (level.amount > avgSize * 10) probability += 20;
    else if (level.amount > avgSize * 5) probability += 10;

    // 4. Round number prices (more likely to be icebergs)
    const priceStr = level.price.toString();
    if (priceStr.endsWith('000') || priceStr.endsWith('500')) {
      probability += 15;
    }

    return Math.min(100, Math.max(0, probability));
  }

  /**
   * Calculate potential price impact if order is filled
   */
  private static calculatePotentialImpact(
    level: any,
    snapshot: OrderBookSnapshot,
    side: 'bid' | 'ask'
  ): number {
    const totalSize = this.estimateTotalSize(level, this.calculateIcebergProbability(level, snapshot, side));
    const midPrice = snapshot.midPrice || ((snapshot.bestBid || 0) + (snapshot.bestAsk || 0)) / 2;
    
    // Simplified impact calculation
    // In reality, this would need more sophisticated modeling
    const impactFactor = totalSize / (snapshot.totalDepth || 1);
    const priceImpact = impactFactor * 0.1; // 10% of impact factor as price impact
    
    return Math.min(100, priceImpact * 100); // Return as percentage
  }

  /**
   * Classify order type based on characteristics
   */
  private static classifyOrderType(
    level: any,
    snapshot: OrderBookSnapshot,
    side: 'bid' | 'ask',
    icebergProbability: number
  ): 'iceberg' | 'whale' | 'market_maker' {
    if (icebergProbability > 70) return 'iceberg';
    
    const sizeUSD = level.price * level.amount;
    if (sizeUSD > 10000000) return 'whale'; // $10M+
    
    return 'market_maker';
  }

  /**
   * Estimate total size of iceberg order
   */
  private static estimateTotalSize(level: any, icebergProbability: number): number {
    if (icebergProbability < 30) return level.amount;
    
    // Estimate based on probability
    const multiplier = 1 + (icebergProbability / 100) * 4; // 1x to 5x multiplier
    return level.amount * multiplier;
  }

  /**
   * Calculate average order size for comparison
   */
  private static calculateAverageOrderSize(
    snapshot: OrderBookSnapshot,
    side: 'bid' | 'ask'
  ): number {
    const levels = side === 'bid' ? snapshot.bids : snapshot.asks;
    if (levels.length === 0) return 0;
    
    const totalAmount = levels.reduce((sum, level) => sum + level.amount, 0);
    return totalAmount / levels.length;
  }

  /**
   * Store detected large orders
   */
  static async storeLargeOrders(orders: LargeOrder[]): Promise<void> {
    if (orders.length === 0) return;

    try {
      await db.insert(largeOrdersDetected).values(
        orders.map((order) => ({
          exchangeId: order.exchangeId,
          symbol: order.symbol,
          timestamp: order.timestamp,
          side: order.side,
          priceLevel: order.priceLevel.toString(),
          visibleSize: order.visibleSize.toString(),
          estimatedTotalSize: order.estimatedTotalSize?.toString(),
          icebergProbability: order.icebergProbability.toString(),
          orderType: order.orderType,
          potentialImpact: order.potentialImpact?.toString(),
          status: order.status,
          filledSize: order.filledSize.toString(),
        }))
      );

      logger.info('Stored large orders', {
        exchangeId: orders[0].exchangeId,
        symbol: orders[0].symbol,
        count: orders.length,
      });
    } catch (error) {
      logger.error('Failed to store large orders', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Detect spoofing events
   */
  static detectSpoofing(
    snapshot: OrderBookSnapshot,
    minSizeUSD: number = 50000,
    windowMinutes: number = 10
  ): SpoofingEvent[] {
    const spoofingEvents: SpoofingEvent[] = [];
    
    // Look for patterns that suggest spoofing
    const largeBids = snapshot.bids.filter(level => (level.price * level.amount) >= minSizeUSD);
    const largeAsks = snapshot.asks.filter(level => (level.price * level.amount) >= minSizeUSD);

    // Detect layering (multiple large orders at different price levels)
    if (largeBids.length >= 3) {
      const layeringProbability = this.calculateLayeringProbability(largeBids);
      if (layeringProbability > 60) {
        spoofingEvents.push({
          exchangeId: snapshot.exchangeId,
          symbol: snapshot.symbol,
          detectedAt: snapshot.timestamp,
          side: 'bid',
          priceLevel: largeBids[0].price,
          orderSize: largeBids[0].amount,
          spoofingType: 'layering',
          confidenceScore: layeringProbability,
          layerCount: largeBids.length,
          marketImpact: this.calculateMarketImpact(largeBids),
          resolved: false,
        });
      }
    }

    if (largeAsks.length >= 3) {
      const layeringProbability = this.calculateLayeringProbability(largeAsks);
      if (layeringProbability > 60) {
        spoofingEvents.push({
          exchangeId: snapshot.exchangeId,
          symbol: snapshot.symbol,
          detectedAt: snapshot.timestamp,
          side: 'ask',
          priceLevel: largeAsks[0].price,
          orderSize: largeAsks[0].amount,
          spoofingType: 'layering',
          confidenceScore: layeringProbability,
          layerCount: largeAsks.length,
          marketImpact: this.calculateMarketImpact(largeAsks),
          resolved: false,
        });
      }
    }

    // Detect quote stuffing (rapid order placement/cancellation)
    // This would require historical data, so simplified for now
    const quoteStuffingProbability = this.detectQuoteStuffingPattern(snapshot);
    if (quoteStuffingProbability > 70) {
      spoofingEvents.push({
        exchangeId: snapshot.exchangeId,
        symbol: snapshot.symbol,
        detectedAt: snapshot.timestamp,
        side: 'bid',
        priceLevel: 0,
        spoofingType: 'quote_stuffing',
        confidenceScore: quoteStuffingProbability,
        marketImpact: 0,
        resolved: false,
      });
    }

    logger.info('Detected spoofing events', {
      exchangeId: snapshot.exchangeId,
      symbol: snapshot.symbol,
      count: spoofingEvents.length,
    });

    return spoofingEvents;
  }

  /**
   * Calculate layering probability
   */
  private static calculateLayeringProbability(levels: any[]): number {
    if (levels.length < 3) return 0;

    // Check if orders are evenly spaced
    const prices = levels.map(l => l.price).sort((a, b) => b - a);
    const gaps = [];
    
    for (let i = 0; i < prices.length - 1; i++) {
      gaps.push(prices[i] - prices[i + 1]);
    }

    // Calculate variance in gaps
    const avgGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const variance = gaps.reduce((sum, gap) => sum + Math.pow(gap - avgGap, 2), 0) / gaps.length;
    const coefficient = Math.sqrt(variance) / avgGap;

    // Lower coefficient = more regular spacing = higher layering probability
    return Math.max(0, 100 - coefficient * 100);
  }

  /**
   * Calculate market impact of orders
   */
  private static calculateMarketImpact(levels: any[]): number {
    const totalSize = levels.reduce((sum, level) => sum + (level.price * level.amount), 0);
    // Simplified impact calculation
    return Math.min(100, (totalSize / 10000000) * 100); // Normalize to $10M
  }

  /**
   * Detect quote stuffing pattern
   */
  private static detectQuoteStuffingPattern(snapshot: OrderBookSnapshot): number {
    // This is a simplified detection
    // Real implementation would need historical order book data
    
    const totalLevels = snapshot.bids.length + snapshot.asks.length;
    const avgSize = (snapshot.bids.reduce((sum, b) => sum + b.amount, 0) + 
                    snapshot.asks.reduce((sum, a) => sum + a.amount, 0)) / totalLevels;
    
    // Look for many small orders (potential stuffing)
    const smallOrders = snapshot.bids.filter(b => b.amount < avgSize * 0.1).length +
                       snapshot.asks.filter(a => a.amount < avgSize * 0.1).length;
    
    const smallOrderRatio = smallOrders / totalLevels;
    
    // High ratio of small orders suggests quote stuffing
    return Math.min(100, smallOrderRatio * 200);
  }

  /**
   * Store spoofing events
   */
  static async storeSpoofingEvents(events: SpoofingEvent[]): Promise<void> {
    if (events.length === 0) return;

    try {
      await db.insert(spoofingEvents).values(
        events.map((event) => ({
          exchangeId: event.exchangeId,
          symbol: event.symbol,
          detectedAt: event.detectedAt,
          side: event.side,
          priceLevel: event.priceLevel.toString(),
          orderSize: event.orderSize?.toString(),
          spoofingType: event.spoofingType,
          confidenceScore: event.confidenceScore.toString(),
          orderLifetimeMs: event.orderLifetimeMs,
          layerCount: event.layerCount,
          marketImpact: event.marketImpact?.toString(),
          resolved: event.resolved,
        }))
      );

      logger.info('Stored spoofing events', {
        exchangeId: events[0].exchangeId,
        symbol: events[0].symbol,
        count: events.length,
      });
    } catch (error) {
      logger.error('Failed to store spoofing events', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get active large orders
   */
  static async getActiveLargeOrders(
    exchangeId: string,
    symbol: string,
    minSizeUSD: number = 100000
  ): Promise<LargeOrder[]> {
    try {
      const results = await db
        .select()
        .from(largeOrdersDetected)
        .where(
          and(
            eq(largeOrdersDetected.exchangeId, exchangeId),
            eq(largeOrdersDetected.symbol, symbol),
            eq(largeOrdersDetected.status, 'active'),
            gte(largeOrdersDetected.visibleSize, minSizeUSD.toString())
          )
        )
        .orderBy(desc(largeOrdersDetected.timestamp))
        .limit(50);

      return results.map((row) => ({
        id: row.id,
        exchangeId: row.exchangeId,
        symbol: row.symbol,
        timestamp: row.timestamp,
        side: row.side as 'bid' | 'ask',
        priceLevel: parseFloat(row.priceLevel ?? '0'),
        visibleSize: parseFloat(row.visibleSize ?? '0'),
        estimatedTotalSize: row.estimatedTotalSize ? parseFloat(row.estimatedTotalSize) : undefined,
        icebergProbability: parseFloat(row.icebergProbability ?? '0'),
        orderType: row.orderType as 'iceberg' | 'whale' | 'market_maker',
        potentialImpact: row.potentialImpact ? parseFloat(row.potentialImpact) : undefined,
        status: row.status as 'active' | 'partially_filled' | 'filled' | 'cancelled',
        filledSize: parseFloat(row.filledSize ?? '0'),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }));
    } catch (error) {
      logger.error('Failed to get active large orders', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Analyze and store large orders and spoofing events
   */
  static async analyzeAndStore(
    exchangeId: string,
    symbol: string,
    minSizeUSD: number = 100000
  ): Promise<{
    largeOrders: LargeOrder[];
    spoofingEvents: SpoofingEvent[];
  }> {
    // Get latest snapshot
    const snapshot = await OrderBookSnapshotService.getLatestSnapshot(exchangeId, symbol);
    if (!snapshot) {
      throw new BadRequestError('No order book snapshot found');
    }

    // Detect large orders
    const largeOrders = this.detectLargeOrders(snapshot, minSizeUSD);
    await this.storeLargeOrders(largeOrders);

    // Detect spoofing
    const spoofingEvents = this.detectSpoofing(snapshot, minSizeUSD * 0.5);
    await this.storeSpoofingEvents(spoofingEvents);

    logger.info('Analyzed and stored large orders and spoofing events', {
      exchangeId,
      symbol,
      largeOrdersCount: largeOrders.length,
      spoofingEventsCount: spoofingEvents.length,
    });

    return { largeOrders, spoofingEvents };
  }
}