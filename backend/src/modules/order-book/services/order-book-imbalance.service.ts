/**
 * Order Book Imbalance Service
 * Real-time order book imbalance analysis
 * 
 * Features:
 * - Multi-level imbalance calculation
 * - Pressure score computation
 * - Momentum tracking
 * - Historical imbalance data
 */

import { db } from '@/db';
import { eq, and, desc, gte, lte, sql } from 'drizzle-orm';
import { orderBookImbalance, orderBookSnapshots } from '../schema/order-book.schema';
import { OrderBookSnapshotService } from './order-book-snapshot.service';
import logger from '@/utils/logger';
import { BadRequestError } from '@/utils/errors';
import type {
  OrderBookSnapshot,
  OrderBookImbalance,
} from '../types/order-book.types';

export class OrderBookImbalanceService {
  /**
   * Calculate order book imbalance at multiple depth levels
   */
  static calculateImbalance(
    snapshot: OrderBookSnapshot,
    depth: number = 10
  ): OrderBookImbalance {
    const bids = snapshot.bids.slice(0, depth);
    const asks = snapshot.asks.slice(0, depth);

    // Calculate depth at different levels
    const depth5 = this.calculateDepthImbalance(snapshot, 5);
    const depth10 = this.calculateDepthImbalance(snapshot, 10);
    const depth20 = this.calculateDepthImbalance(snapshot, 20);
    const depth50 = this.calculateDepthImbalance(snapshot, 50);

    // Calculate volume imbalance (USD value)
    const bidVolume = this.calculateVolume(bids);
    const askVolume = this.calculateVolume(asks);
    const volumeImbalance = bidVolume + askVolume > 0 
      ? (bidVolume - askVolume) / (bidVolume + askVolume) 
      : 0;

    // Calculate pressure score (-100 to +100)
    // Positive = buying pressure, Negative = selling pressure
    const pressureScore = this.calculatePressureScore(depth10, volumeImbalance);

    return {
      exchangeId: snapshot.exchangeId,
      symbol: snapshot.symbol,
      timestamp: snapshot.timestamp,
      imbalance5: depth5,
      imbalance10: depth10,
      imbalance20: depth20,
      imbalance50: depth50,
      volumeImbalance,
      pressureScore,
      // These will be calculated in historical context
      imbalanceMomentum: 0,
      cumulativeImbalance: 0,
    };
  }

  /**
   * Calculate imbalance at specific depth
   */
  private static calculateDepthImbalance(
    snapshot: OrderBookSnapshot,
    depth: number
  ): number {
    const bids = snapshot.bids.slice(0, depth);
    const asks = snapshot.asks.slice(0, depth);

    const bidDepth = this.calculateVolume(bids);
    const askDepth = this.calculateVolume(asks);

    if (bidDepth + askDepth === 0) return 0;

    return (bidDepth - askDepth) / (bidDepth + askDepth);
  }

  /**
   * Calculate volume (USD value) for levels
   */
  private static calculateVolume(levels: any[]): number {
    return levels.reduce((sum, level) => sum + (level.price * level.amount), 0);
  }

  /**
   * Calculate pressure score based on imbalance and volume
   */
  private static calculatePressureScore(
    imbalance: number,
    volumeImbalance: number
  ): number {
    // Weighted combination of imbalance and volume
    const imbalanceWeight = 0.7;
    const volumeWeight = 0.3;

    const combinedScore = (imbalance * imbalanceWeight) + (volumeImbalance * volumeWeight);
    
    // Scale to -100 to +100 range
    return Math.max(-100, Math.min(100, combinedScore * 100));
  }

  /**
   * Store imbalance data
   */
  static async storeImbalance(imbalance: OrderBookImbalance): Promise<void> {
    try {
      await db.insert(orderBookImbalance).values({
        exchangeId: imbalance.exchangeId,
        symbol: imbalance.symbol,
        timestamp: imbalance.timestamp,
        imbalance5: imbalance.imbalance5.toString(),
        imbalance10: imbalance.imbalance10.toString(),
        imbalance20: imbalance.imbalance20.toString(),
        imbalance50: imbalance.imbalance50.toString(),
        volumeImbalance: imbalance.volumeImbalance.toString(),
        pressureScore: imbalance.pressureScore.toString(),
        imbalanceMomentum: imbalance.imbalanceMomentum?.toString(),
        cumulativeImbalance: imbalance.cumulativeImbalance?.toString(),
      });

      logger.debug('Stored order book imbalance', {
        exchangeId: imbalance.exchangeId,
        symbol: imbalance.symbol,
        pressureScore: imbalance.pressureScore.toFixed(2),
      });
    } catch (error) {
      logger.error('Failed to store imbalance', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get latest imbalance data
   */
  static async getLatestImbalance(
    exchangeId: string,
    symbol: string
  ): Promise<OrderBookImbalance | null> {
    try {
      const [result] = await db
        .select()
        .from(orderBookImbalance)
        .where(
          and(
            eq(orderBookImbalance.exchangeId, exchangeId),
            eq(orderBookImbalance.symbol, symbol)
          )
        )
        .orderBy(desc(orderBookImbalance.timestamp))
        .limit(1);

      if (!result) return null;

      return {
        id: result.id,
        exchangeId: result.exchangeId,
        symbol: result.symbol,
        timestamp: result.timestamp,
        imbalance5: parseFloat(result.imbalance5 ?? '0'),
        imbalance10: parseFloat(result.imbalance10 ?? '0'),
        imbalance20: parseFloat(result.imbalance20 ?? '0'),
        imbalance50: parseFloat(result.imbalance50 ?? '0'),
        volumeImbalance: parseFloat(result.volumeImbalance ?? '0'),
        pressureScore: parseFloat(result.pressureScore ?? '0'),
        imbalanceMomentum: result.imbalanceMomentum ? parseFloat(result.imbalanceMomentum) : undefined,
        cumulativeImbalance: result.cumulativeImbalance ? parseFloat(result.cumulativeImbalance) : undefined,
        createdAt: result.createdAt,
      };
    } catch (error) {
      logger.error('Failed to get latest imbalance', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get imbalance history
   */
  static async getImbalanceHistory(
    exchangeId: string,
    symbol: string,
    startTime: Date,
    endTime: Date,
    limit: number = 100
  ): Promise<OrderBookImbalance[]> {
    try {
      const results = await db
        .select()
        .from(orderBookImbalance)
        .where(
          and(
            eq(orderBookImbalance.exchangeId, exchangeId),
            eq(orderBookImbalance.symbol, symbol),
            gte(orderBookImbalance.timestamp, startTime),
            lte(orderBookImbalance.timestamp, endTime)
          )
        )
        .orderBy(desc(orderBookImbalance.timestamp))
        .limit(limit);

      return results.map((row) => ({
        id: row.id,
        exchangeId: row.exchangeId,
        symbol: row.symbol,
        timestamp: row.timestamp,
        imbalance5: parseFloat(row.imbalance5 ?? '0'),
        imbalance10: parseFloat(row.imbalance10 ?? '0'),
        imbalance20: parseFloat(row.imbalance20 ?? '0'),
        imbalance50: parseFloat(row.imbalance50 ?? '0'),
        volumeImbalance: parseFloat(row.volumeImbalance ?? '0'),
        pressureScore: parseFloat(row.pressureScore ?? '0'),
        imbalanceMomentum: row.imbalanceMomentum ? parseFloat(row.imbalanceMomentum) : undefined,
        cumulativeImbalance: row.cumulativeImbalance ? parseFloat(row.cumulativeImbalance) : undefined,
        createdAt: row.createdAt,
      }));
    } catch (error) {
      logger.error('Failed to get imbalance history', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Calculate momentum and cumulative imbalance
   */
  static async calculateMomentumAndCumulative(
    exchangeId: string,
    symbol: string,
    currentImbalance: OrderBookImbalance,
    windowMinutes: number = 5
  ): Promise<{
    momentum: number;
    cumulative: number;
  }> {
    try {
      const startTime = new Date(currentImbalance.timestamp.getTime() - windowMinutes * 60 * 1000);
      
      const history = await this.getImbalanceHistory(
        exchangeId,
        symbol,
        startTime,
        currentImbalance.timestamp,
        50 // Last 50 points
      );

      if (history.length < 2) {
        return { momentum: 0, cumulative: 0 };
      }

      // Calculate momentum (rate of change)
      const recent = history.slice(0, 5); // Last 5 points
      const older = history.slice(5, 10); // Previous 5 points

      const recentAvg = recent.reduce((sum, h) => sum + h.imbalance10, 0) / recent.length;
      const olderAvg = older.reduce((sum, h) => sum + h.imbalance10, 0) / older.length;
      const momentum = recentAvg - olderAvg;

      // Calculate cumulative imbalance
      const cumulative = history.reduce((sum, h) => sum + h.imbalance10, 0);

      return { momentum, cumulative };
    } catch (error) {
      logger.error('Failed to calculate momentum and cumulative', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { momentum: 0, cumulative: 0 };
    }
  }

  /**
   * Analyze and store complete imbalance data
   */
  static async analyzeAndStore(
    exchangeId: string,
    symbol: string,
    depth: number = 10
  ): Promise<OrderBookImbalance> {
    // Get latest snapshot
    const snapshot = await OrderBookSnapshotService.getLatestSnapshot(exchangeId, symbol);
    if (!snapshot) {
      throw new BadRequestError('No order book snapshot found');
    }

    // Calculate imbalance
    const imbalance = this.calculateImbalance(snapshot, depth);

    // Calculate momentum and cumulative
    const { momentum, cumulative } = await this.calculateMomentumAndCumulative(
      exchangeId,
      symbol,
      imbalance
    );

    // Update imbalance with calculated values
    imbalance.imbalanceMomentum = momentum;
    imbalance.cumulativeImbalance = cumulative;

    // Store imbalance
    await this.storeImbalance(imbalance);

    logger.info('Analyzed and stored order book imbalance', {
      exchangeId,
      symbol,
      pressureScore: imbalance.pressureScore.toFixed(2),
      momentum: momentum.toFixed(4),
      cumulative: cumulative.toFixed(4),
    });

    return imbalance;
  }

  /**
   * Get imbalance statistics
   */
  static async getImbalanceStatistics(
    exchangeId: string,
    symbol: string,
    startTime: Date,
    endTime: Date
  ): Promise<{
    avgImbalance10: number;
    maxPressure: number;
    minPressure: number;
    avgPressure: number;
    extremeEvents: number; // Count of pressure > 80 or < -80
  }> {
    try {
      const [result] = await db
        .select({
          avgImbalance10: sql<number>`AVG(${orderBookImbalance.imbalance10})::float`,
          maxPressure: sql<number>`MAX(${orderBookImbalance.pressureScore})::float`,
          minPressure: sql<number>`MIN(${orderBookImbalance.pressureScore})::float`,
          avgPressure: sql<number>`AVG(${orderBookImbalance.pressureScore})::float`,
          extremeEvents: sql<number>`COUNT(CASE WHEN ABS(${orderBookImbalance.pressureScore}) > 80 THEN 1 END)::int`,
        })
        .from(orderBookImbalance)
        .where(
          and(
            eq(orderBookImbalance.exchangeId, exchangeId),
            eq(orderBookImbalance.symbol, symbol),
            gte(orderBookImbalance.timestamp, startTime),
            lte(orderBookImbalance.timestamp, endTime)
          )
        );

      return {
        avgImbalance10: result?.avgImbalance10 || 0,
        maxPressure: result?.maxPressure || 0,
        minPressure: result?.minPressure || 0,
        avgPressure: result?.avgPressure || 0,
        extremeEvents: result?.extremeEvents || 0,
      };
    } catch (error) {
      logger.error('Failed to get imbalance statistics', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }
}