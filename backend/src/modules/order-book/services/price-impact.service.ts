/**
 * Price Impact Service
 * Advanced price impact analysis and slippage estimation
 * 
 * Features:
 * - Multi-tier price impact calculation
 * - Slippage estimation
 * - Liquidity score calculation
 * - Execution cost analysis
 */

import { db } from '@/db';
import { eq, and, desc, gte, lte, sql } from 'drizzle-orm';
import { priceImpactEstimates, liquidityScores, orderBookSnapshots } from '../schema/order-book.schema';
import { OrderBookSnapshotService } from './order-book-snapshot.service';
import logger from '@/utils/logger';
import { BadRequestError } from '@/utils/errors';
import type {
  OrderBookSnapshot,
  PriceImpactEstimate,
  LiquidityScore,
} from '../types/order-book.types';

export class PriceImpactService {
  /**
   * Estimate price impact for different order sizes
   */
  static estimatePriceImpact(
    snapshot: OrderBookSnapshot,
    side: 'buy' | 'sell',
    size: number
  ): PriceImpactEstimate {
    const levels = side === 'buy' ? snapshot.asks : snapshot.bids;
    const midPrice = snapshot.midPrice || ((snapshot.bestBid || 0) + (snapshot.bestAsk || 0)) / 2;
    
    // Calculate impact for different size tiers
    const sizeTiers = [1000, 5000, 10000, 50000, 100000, 500000, 1000000];
    const impacts: { [key: string]: number } = {};
    const slippages: { [key: string]: number } = {};

    sizeTiers.forEach(tierSize => {
      const { impact, slippage } = this.calculateImpactForSize(levels, midPrice, tierSize, side);
      impacts[`size${tierSize}`] = impact;
      slippages[`slippage${tierSize}`] = slippage;
    });

    // Calculate liquidity score
    const liquidityScore = this.calculateLiquidityScore(snapshot);

    return {
      exchangeId: snapshot.exchangeId,
      symbol: snapshot.symbol,
      calculatedAt: new Date(),
      impact1k: impacts.size1000,
      impact5k: impacts.size5000,
      impact10k: impacts.size10000,
      impact50k: impacts.size50000,
      impact100k: impacts.size100000,
      impact500k: impacts.size500000,
      impact1m: impacts.size1000000,
      slippage1k: slippages.slippage1000,
      slippage10k: slippages.slippage10000,
      slippage100k: slippages.slippage100000,
      liquidityScore: liquidityScore.score,
    };
  }

  /**
   * Calculate impact for specific order size
   */
  private static calculateImpactForSize(
    levels: any[],
    midPrice: number,
    orderSize: number,
    side: 'buy' | 'sell'
  ): { impact: number; slippage: number } {
    let remainingSize = orderSize;
    let totalCost = 0;
    let averagePrice = 0;

    for (const level of levels) {
      if (remainingSize <= 0) break;

      const levelSize = Math.min(remainingSize, level.amount);
      const levelCost = levelSize * level.price;
      
      totalCost += levelCost;
      remainingSize -= levelSize;
    }

    if (remainingSize > 0) {
      // Not enough liquidity - estimate worst case
      const lastLevel = levels[levels.length - 1];
      const worstCasePrice = lastLevel.price * 1.1; // 10% worse than last level
      totalCost += remainingSize * worstCasePrice;
    }

    averagePrice = totalCost / orderSize;
    const slippage = Math.abs(averagePrice - midPrice);
    const impact = (slippage / midPrice) * 100;

    return { impact, slippage };
  }

  /**
   * Calculate comprehensive liquidity score
   */
  static calculateLiquidityScore(snapshot: OrderBookSnapshot): LiquidityScore {
    const depth = this.analyzeDepth(snapshot);
    const spread = this.analyzeSpread(snapshot);
    const volume = this.analyzeVolume(snapshot);
    const stability = this.analyzeStability(snapshot);

    // Component scores (0-100)
    const depthScore = this.scoreDepth(depth);
    const spreadScore = this.scoreSpread(spread);
    const volumeScore = this.scoreVolume(volume);
    const stabilityScore = this.scoreStability(stability);

    // Overall score (weighted average)
    const score = (
      depthScore * 0.3 +
      spreadScore * 0.3 +
      volumeScore * 0.2 +
      stabilityScore * 0.2
    );

    // Determine regime
    let regime: 'abundant' | 'normal' | 'scarce' | 'crisis';
    if (score >= 80) regime = 'abundant';
    else if (score >= 60) regime = 'normal';
    else if (score >= 40) regime = 'scarce';
    else regime = 'crisis';

    return {
      exchangeId: snapshot.exchangeId,
      symbol: snapshot.symbol,
      timestamp: snapshot.timestamp,
      score,
      depthScore,
      spreadScore,
      volumeScore,
      stabilityScore,
      regime,
      bidDepth: depth.bidDepth50,
      askDepth: depth.askDepth50,
      spread: spread.absolute,
    };
  }

  /**
   * Analyze order book depth
   */
  private static analyzeDepth(snapshot: OrderBookSnapshot): {
    bidDepth10: number;
    askDepth10: number;
    bidDepth50: number;
    askDepth50: number;
  } {
    const bidDepth10 = this.calculateDepth(snapshot.bids.slice(0, 10));
    const askDepth10 = this.calculateDepth(snapshot.asks.slice(0, 10));
    const bidDepth50 = this.calculateDepth(snapshot.bids.slice(0, 50));
    const askDepth50 = this.calculateDepth(snapshot.asks.slice(0, 50));

    return { bidDepth10, askDepth10, bidDepth50, askDepth50 };
  }

  /**
   * Analyze spread metrics
   */
  private static analyzeSpread(snapshot: OrderBookSnapshot): {
    absolute: number;
    percent: number;
    bps: number;
  } {
    const bestBid = snapshot.bestBid || snapshot.bids[0]?.price || 0;
    const bestAsk = snapshot.bestAsk || snapshot.asks[0]?.price || 0;
    const absolute = bestAsk - bestBid;
    const midPrice = (bestBid + bestAsk) / 2;
    const percent = midPrice > 0 ? (absolute / midPrice) * 100 : 0;
    const bps = percent * 100;

    return { absolute, percent, bps };
  }

  /**
   * Analyze volume characteristics
   */
  private static analyzeVolume(snapshot: OrderBookSnapshot): {
    totalVolume: number;
    averageSize: number;
    volumeConcentration: number;
  } {
    const allLevels = [...snapshot.bids, ...snapshot.asks];
    const totalVolume = allLevels.reduce((sum, level) => sum + level.amount, 0);
    const averageSize = allLevels.length > 0 ? totalVolume / allLevels.length : 0;

    // Calculate volume concentration (Gini coefficient)
    const sortedAmounts = allLevels.map(l => l.amount).sort((a, b) => a - b);
    const n = sortedAmounts.length;
    let sumOfDifferences = 0;
    
    for (let i = 0; i < n; i++) {
      sumOfDifferences += (2 * (i + 1) - n - 1) * sortedAmounts[i];
    }
    
    const volumeConcentration = n > 0 && totalVolume > 0 
      ? sumOfDifferences / (n * totalVolume) 
      : 0;

    return { totalVolume, averageSize, volumeConcentration };
  }

  /**
   * Analyze stability (bid-ask balance)
   */
  private static analyzeStability(snapshot: OrderBookSnapshot): {
    imbalance: number;
    depthRatio: number;
    levelCount: number;
  } {
    const bidDepth = this.calculateDepth(snapshot.bids.slice(0, 10));
    const askDepth = this.calculateDepth(snapshot.asks.slice(0, 10));
    const totalDepth = bidDepth + askDepth;
    
    const imbalance = totalDepth > 0 ? (bidDepth - askDepth) / totalDepth : 0;
    const depthRatio = askDepth > 0 ? bidDepth / askDepth : 1;
    const levelCount = snapshot.bids.length + snapshot.asks.length;

    return { imbalance, depthRatio, levelCount };
  }

  /**
   * Calculate depth (USD value) for levels
   */
  private static calculateDepth(levels: any[]): number {
    return levels.reduce((sum, level) => sum + (level.price * level.amount), 0);
  }

  /**
   * Score depth component (0-100)
   */
  private static scoreDepth(depth: any): number {
    const totalDepth = depth.bidDepth50 + depth.askDepth50;
    // Normalize: $1M = 100 score
    return Math.min(100, (totalDepth / 1000000) * 100);
  }

  /**
   * Score spread component (0-100)
   */
  private static scoreSpread(spread: any): number {
    // Tighter spread = higher score
    // 0.01% = 100, 1% = 0
    return Math.max(0, 100 - spread.percent * 100);
  }

  /**
   * Score volume component (0-100)
   */
  private static scoreVolume(volume: any): number {
    // Higher volume = higher score
    // Normalize to 100 BTC
    return Math.min(100, (volume.totalVolume / 100) * 100);
  }

  /**
   * Score stability component (0-100)
   */
  private static scoreStability(stability: any): number {
    // More balanced = higher score
    const imbalancePenalty = Math.abs(stability.imbalance) * 200;
    const ratioPenalty = Math.abs(1 - stability.depthRatio) * 50;
    const levelBonus = Math.min(20, stability.levelCount / 5);
    
    return Math.max(0, 100 - imbalancePenalty - ratioPenalty + levelBonus);
  }

  /**
   * Store price impact estimate
   */
  static async storePriceImpactEstimate(estimate: PriceImpactEstimate): Promise<void> {
    try {
      await db.insert(priceImpactEstimates).values({
        exchangeId: estimate.exchangeId,
        symbol: estimate.symbol,
        calculatedAt: estimate.calculatedAt,
        size1k: estimate.impact1k?.toString(),
        size5k: estimate.impact5k?.toString(),
        size10k: estimate.impact10k?.toString(),
        size50k: estimate.impact50k?.toString(),
        size100k: estimate.impact100k?.toString(),
        size500k: estimate.impact500k?.toString(),
        size1m: estimate.impact1m?.toString(),
        slippage1k: estimate.slippage1k?.toString(),
        slippage10k: estimate.slippage10k?.toString(),
        slippage100k: estimate.slippage100k?.toString(),
        liquidityScore: estimate.liquidityScore?.toString(),
      });

      logger.debug('Stored price impact estimate', {
        exchangeId: estimate.exchangeId,
        symbol: estimate.symbol,
        liquidityScore: estimate.liquidityScore?.toFixed(2),
      });
    } catch (error) {
      logger.error('Failed to store price impact estimate', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Store liquidity score
   */
  static async storeLiquidityScore(score: LiquidityScore): Promise<void> {
    try {
      await db.insert(liquidityScores).values({
        exchangeId: score.exchangeId,
        symbol: score.symbol,
        timestamp: score.timestamp,
        score: score.score.toString(),
        depthScore: score.depthScore?.toString(),
        spreadScore: score.spreadScore?.toString(),
        volumeScore: score.volumeScore?.toString(),
        stabilityScore: score.stabilityScore?.toString(),
        regime: score.regime,
        bidDepth: score.bidDepth?.toString(),
        askDepth: score.askDepth?.toString(),
        spread: score.spread?.toString(),
      });

      logger.debug('Stored liquidity score', {
        exchangeId: score.exchangeId,
        symbol: score.symbol,
        score: score.score.toFixed(2),
        regime: score.regime,
      });
    } catch (error) {
      logger.error('Failed to store liquidity score', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get latest price impact estimate
   */
  static async getLatestPriceImpactEstimate(
    exchangeId: string,
    symbol: string
  ): Promise<PriceImpactEstimate | null> {
    try {
      const [result] = await db
        .select()
        .from(priceImpactEstimates)
        .where(
          and(
            eq(priceImpactEstimates.exchangeId, exchangeId),
            eq(priceImpactEstimates.symbol, symbol)
          )
        )
        .orderBy(desc(priceImpactEstimates.calculatedAt))
        .limit(1);

      if (!result) return null;

      return {
        id: result.id,
        exchangeId: result.exchangeId,
        symbol: result.symbol,
        calculatedAt: result.calculatedAt,
        impact1k: result.size1k ? parseFloat(result.size1k) : undefined,
        impact5k: result.size5k ? parseFloat(result.size5k) : undefined,
        impact10k: result.size10k ? parseFloat(result.size10k) : undefined,
        impact50k: result.size50k ? parseFloat(result.size50k) : undefined,
        impact100k: result.size100k ? parseFloat(result.size100k) : undefined,
        impact500k: result.size500k ? parseFloat(result.size500k) : undefined,
        impact1m: result.size1m ? parseFloat(result.size1m) : undefined,
        slippage1k: result.slippage1k ? parseFloat(result.slippage1k) : undefined,
        slippage10k: result.slippage10k ? parseFloat(result.slippage10k) : undefined,
        slippage100k: result.slippage100k ? parseFloat(result.slippage100k) : undefined,
        liquidityScore: result.liquidityScore ? parseFloat(result.liquidityScore) : undefined,
        createdAt: result.createdAt,
      };
    } catch (error) {
      logger.error('Failed to get latest price impact estimate', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Get latest liquidity score
   */
  static async getLatestLiquidityScore(
    exchangeId: string,
    symbol: string
  ): Promise<LiquidityScore | null> {
    try {
      const [result] = await db
        .select()
        .from(liquidityScores)
        .where(
          and(
            eq(liquidityScores.exchangeId, exchangeId),
            eq(liquidityScores.symbol, symbol)
          )
        )
        .orderBy(desc(liquidityScores.timestamp))
        .limit(1);

      if (!result) return null;

      return {
        id: result.id,
        exchangeId: result.exchangeId,
        symbol: result.symbol,
        timestamp: result.timestamp,
        score: parseFloat(result.score),
        depthScore: result.depthScore ? parseFloat(result.depthScore) : undefined,
        spreadScore: result.spreadScore ? parseFloat(result.spreadScore) : undefined,
        volumeScore: result.volumeScore ? parseFloat(result.volumeScore) : undefined,
        stabilityScore: result.stabilityScore ? parseFloat(result.stabilityScore) : undefined,
        regime: result.regime as 'abundant' | 'normal' | 'scarce' | 'crisis',
        bidDepth: result.bidDepth ? parseFloat(result.bidDepth) : undefined,
        askDepth: result.askDepth ? parseFloat(result.askDepth) : undefined,
        spread: result.spread ? parseFloat(result.spread) : undefined,
        createdAt: result.createdAt,
      };
    } catch (error) {
      logger.error('Failed to get latest liquidity score', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  /**
   * Analyze and store complete price impact data
   */
  static async analyzeAndStore(
    exchangeId: string,
    symbol: string,
    side: 'buy' | 'sell',
    size: number
  ): Promise<{
    priceImpact: PriceImpactEstimate;
    liquidityScore: LiquidityScore;
  }> {
    // Get latest snapshot
    const snapshot = await OrderBookSnapshotService.getLatestSnapshot(exchangeId, symbol);
    if (!snapshot) {
      throw new BadRequestError('No order book snapshot found');
    }

    // Calculate price impact
    const priceImpact = this.estimatePriceImpact(snapshot, side, size);
    await this.storePriceImpactEstimate(priceImpact);

    // Calculate liquidity score
    const liquidityScore = this.calculateLiquidityScore(snapshot);
    await this.storeLiquidityScore(liquidityScore);

    logger.info('Analyzed and stored price impact data', {
      exchangeId,
      symbol,
      side,
      size,
      liquidityScore: liquidityScore.score.toFixed(2),
      regime: liquidityScore.regime,
    });

    return { priceImpact, liquidityScore };
  }
}