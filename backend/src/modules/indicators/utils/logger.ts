/**
 * Indicators Module Logger
 * Centralized logging utility for indicators module
 * 
 * @module indicators/utils/logger
 */

import logger from '../../../utils/logger';

/**
 * Indicators-specific logger with context
 */
export class IndicatorsLogger {
  private context: string;

  constructor(context: string = 'indicators') {
    this.context = context;
  }

  /**
   * Log debug message
   */
  debug(message: string, meta?: any): void {
    logger.debug(`[${this.context}] ${message}`, meta);
  }

  /**
   * Log info message
   */
  info(message: string, meta?: any): void {
    logger.info(`[${this.context}] ${message}`, meta);
  }

  /**
   * Log warning message
   */
  warn(message: string, meta?: any): void {
    logger.warn(`[${this.context}] ${message}`, meta);
  }

  /**
   * Log error message
   */
  error(message: string, meta?: any): void {
    logger.error(`[${this.context}] ${message}`, meta);
  }

  /**
   * Log calculation start
   */
  calculationStart(indicatorType: string, symbol: string, timeframe: string): void {
    this.debug('Calculation started', {
      indicatorType,
      symbol,
      timeframe,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log calculation success
   */
  calculationSuccess(
    indicatorType: string,
    symbol: string,
    timeframe: string,
    calculationTime: number,
    fromCache: boolean = false
  ): void {
    this.info('Calculation completed', {
      indicatorType,
      symbol,
      timeframe,
      calculationTime,
      fromCache,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log calculation error
   */
  calculationError(
    indicatorType: string,
    symbol: string,
    timeframe: string,
    error: Error,
    calculationTime: number
  ): void {
    this.error('Calculation failed', {
      indicatorType,
      symbol,
      timeframe,
      error: error.message,
      stack: error.stack,
      calculationTime,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log cache hit
   */
  cacheHit(key: string, ttl: number): void {
    this.debug('Cache hit', {
      key,
      ttl,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log cache miss
   */
  cacheMiss(key: string): void {
    this.debug('Cache miss', {
      key,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log cache set
   */
  cacheSet(key: string, ttl: number): void {
    this.debug('Cache set', {
      key,
      ttl,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log cache clear
   */
  cacheClear(filters?: { exchangeId?: string; symbol?: string; indicatorType?: string }): void {
    this.info('Cache cleared', {
      filters,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log preset operation
   */
  presetOperation(operation: string, presetId: string, userId: string, tenantId: string): void {
    this.info(`Preset ${operation}`, {
      presetId,
      userId,
      tenantId,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log batch calculation
   */
  batchCalculation(
    symbol: string,
    timeframe: string,
    indicatorCount: number,
    totalTime: number,
    successCount: number,
    errorCount: number
  ): void {
    this.info('Batch calculation completed', {
      symbol,
      timeframe,
      indicatorCount,
      totalTime,
      successCount,
      errorCount,
      successRate: (successCount / indicatorCount) * 100,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log performance metrics
   */
  performanceMetrics(metrics: {
    totalCalculations: number;
    cacheHitRate: number;
    averageCalculationTime: number;
    mostUsedIndicators: Array<{ type: string; count: number }>;
  }): void {
    this.info('Performance metrics', {
      ...metrics,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log security event
   */
  securityEvent(event: string, details: any): void {
    this.warn(`Security event: ${event}`, {
      ...details,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log rate limit hit
   */
  rateLimitHit(userId: string, endpoint: string, limit: number): void {
    this.warn('Rate limit exceeded', {
      userId,
      endpoint,
      limit,
      timestamp: new Date().toISOString(),
    });
  }
}

// Export singleton instances for different contexts
export const indicatorsLogger = new IndicatorsLogger('indicators');
export const calculatorLogger = new IndicatorsLogger('indicators.calculator');
export const cacheLogger = new IndicatorsLogger('indicators.cache');
export const presetLogger = new IndicatorsLogger('indicators.preset');
export const routeLogger = new IndicatorsLogger('indicators.routes');

export default indicatorsLogger;