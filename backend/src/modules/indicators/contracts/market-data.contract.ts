/**
 * Market Data Service Contract
 * Interface for market data operations used by Indicators module
 * 
 * This contract defines the interface that Indicators module expects
 * from the Market-Data module, ensuring loose coupling and
 * adherence to Clean Architecture principles.
 */

/**
 * OHLCV Candle data structure
 */
export interface OHLCVCandle {
  timestamp: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/**
 * OHLCV fetch request
 */
export interface OHLCVRequest {
  exchangeId: string;
  symbol: string;
  timeframe: string;
  limit?: number;
  startTime?: Date;
  endTime?: Date;
}

/**
 * OHLCV fetch response
 */
export interface OHLCVResponse {
  success: boolean;
  data?: OHLCVCandle[];
  error?: string;
  metadata?: {
    exchangeId: string;
    symbol: string;
    timeframe: string;
    count: number;
    startTime?: Date;
    endTime?: Date;
  };
}

/**
 * Market Data Service Contract
 * Defines the interface for market data operations
 */
export interface IMarketDataService {
  /**
   * Fetch OHLCV data for indicator calculations
   */
  fetchOHLCV(request: OHLCVRequest): Promise<OHLCVResponse>;

  /**
   * Get latest price for a symbol
   */
  getLatestPrice(exchangeId: string, symbol: string): Promise<number | null>;

  /**
   * Get market status
   */
  getMarketStatus(exchangeId: string, symbol: string): Promise<{
    isOpen: boolean;
    nextOpen?: Date;
    nextClose?: Date;
  }>;

  /**
   * Validate symbol exists on exchange
   */
  validateSymbol(exchangeId: string, symbol: string): Promise<boolean>;

  /**
   * Get available timeframes for exchange
   */
  getAvailableTimeframes(exchangeId: string): Promise<string[]>;

  /**
   * Get available symbols for exchange
   */
  getAvailableSymbols(exchangeId: string): Promise<string[]>;

  /**
   * Get exchange information
   */
  getExchangeInfo(exchangeId: string): Promise<{
    id: string;
    name: string;
    isActive: boolean;
    supportedTimeframes: string[];
    supportedSymbols: string[];
  } | null>;
}

/**
 * Market Data Service Factory
 * Factory for creating market data service instances
 */
export interface IMarketDataServiceFactory {
  createMarketDataService(): IMarketDataService;
}

/**
 * Market Data Service Configuration
 */
export interface MarketDataServiceConfig {
  enableCaching: boolean;
  cacheTtl: number;
  enableMetrics: boolean;
  enableLogging: boolean;
  rateLimitPerMinute: number;
  timeoutMs: number;
}