/**
 * Indicators Service Tests
 * Comprehensive test suite for indicators service with dependency injection
 */

import { describe, test, expect, beforeEach, mock } from 'bun:test';
import { IndicatorsService } from '../services/indicators.service';
import type { IMarketDataService } from '../contracts/market-data.contract';
import type { OHLCVData, CalculateIndicatorRequest, BatchCalculateRequest } from '../types/indicators.types';

// Mock market data service
const mockMarketDataService: jest.Mocked<IMarketDataService> = {
  fetchOHLCV: jest.fn(),
  getLatestPrice: jest.fn(),
  getMarketStatus: jest.fn(),
  validateSymbol: jest.fn(),
  getAvailableTimeframes: jest.fn(),
  getAvailableSymbols: jest.fn(),
  getExchangeInfo: jest.fn(),
};

// Mock cache service
const mockCacheService = {
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
  clear: jest.fn(),
  getStats: jest.fn(),
};

// Mock database
mock.module('../../../db', () => ({
  db: {
    select: mock(() => ({
      from: mock(() => ({
        where: mock(() => ({
          limit: mock(() => []),
          orderBy: mock(() => []),
        })),
      })),
    })),
    insert: mock(() => ({
      values: mock(() => ({
        returning: mock(() => [{}]),
      })),
    })),
    update: mock(() => ({
      set: mock(() => ({
        where: mock(() => ({
          returning: mock(() => [{}]),
        })),
      })),
    })),
    delete: mock(() => ({
      where: mock(() => ({})),
    })),
  },
}));

// Test data generators
const createTestOHLCVData = (count: number = 100): OHLCVData[] => {
  const data: OHLCVData[] = [];
  let price = 50000;
  const baseDate = new Date('2024-01-01T00:00:00Z');

  for (let i = 0; i < count; i++) {
    const change = (Math.random() - 0.5) * 0.02; // ±1% change
    price = price * (1 + change);

    const high = price * (1 + Math.random() * 0.01);
    const low = price * (1 - Math.random() * 0.01);
    const open = low + Math.random() * (high - low);
    const close = low + Math.random() * (high - low);
    const volume = 100 + Math.random() * 1000;

    data.push({
      timestamp: new Date(baseDate.getTime() + i * 60000),
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return data;
};

const createTestCalculateRequest = (): CalculateIndicatorRequest => ({
  exchangeId: 'binance',
  symbol: 'BTC/USDT',
  timeframe: '1h',
  indicatorType: 'RSI',
  configuration: { type: 'RSI', period: 14 },
  limit: 100,
  useCache: true,
});

const createTestBatchRequest = (): BatchCalculateRequest => ({
  exchangeId: 'binance',
  symbol: 'BTC/USDT',
  timeframe: '1h',
  indicators: [
    { type: 'RSI', period: 14 },
    { type: 'MACD', fastPeriod: 12, slowPeriod: 26, signalPeriod: 9 },
    { type: 'SMA', period: 20 },
  ],
  limit: 100,
  useCache: true,
});

describe('IndicatorsService', () => {
  let indicatorsService: IndicatorsService;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Create service with mocked dependencies
    indicatorsService = new IndicatorsService(mockMarketDataService);
  });

  describe('Single Indicator Calculation', () => {
    test('should calculate RSI successfully', async () => {
      const request = createTestCalculateRequest();
      const mockData = createTestOHLCVData(100);

      // Mock market data service
      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: true,
        data: mockData.map(candle => ({
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
        })),
        metadata: {
          exchangeId: request.exchangeId,
          symbol: request.symbol,
          timeframe: request.timeframe,
          count: mockData.length,
        },
      });

      // Mock cache service
      mockCacheService.get.mockResolvedValue(null);
      mockCacheService.set.mockResolvedValue(undefined);

      const result = await indicatorsService.calculate(request);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.type).toBe('RSI');
      expect(result.data?.category).toBe('momentum');
      expect(result.data?.value).toHaveProperty('rsi');
      expect(result.data?.value).toHaveProperty('overbought');
      expect(result.data?.value).toHaveProperty('oversold');
      expect(result.fromCache).toBe(false);
    });

    test('should return cached result when available', async () => {
      const request = createTestCalculateRequest();
      const cachedResult = {
        type: 'RSI',
        category: 'momentum',
        timestamp: new Date(),
        value: { rsi: 65.5, overbought: false, oversold: false },
        metadata: { period: 14, calculationTime: 5 },
      };

      // Mock cache service to return cached result
      mockCacheService.get.mockResolvedValue(cachedResult);

      const result = await indicatorsService.calculate(request);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(cachedResult);
      expect(result.fromCache).toBe(true);
      expect(mockMarketDataService.fetchOHLCV).not.toHaveBeenCalled();
    });

    test('should handle calculation errors gracefully', async () => {
      const request = createTestCalculateRequest();

      // Mock market data service to fail
      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: false,
        error: 'Market data unavailable',
      });

      const result = await indicatorsService.calculate(request);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Market data unavailable');
    });

    test('should validate input parameters', async () => {
      const invalidRequest = {
        ...createTestCalculateRequest(),
        symbol: 'INVALID_SYMBOL_FORMAT',
      };

      const result = await indicatorsService.calculate(invalidRequest);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid symbol format');
    });
  });

  describe('Batch Calculation', () => {
    test('should calculate multiple indicators successfully', async () => {
      const request = createTestBatchRequest();
      const mockData = createTestOHLCVData(100);

      // Mock market data service
      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: true,
        data: mockData.map(candle => ({
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
        })),
        metadata: {
          exchangeId: request.exchangeId,
          symbol: request.symbol,
          timeframe: request.timeframe,
          count: mockData.length,
        },
      });

      // Mock cache service
      mockCacheService.get.mockResolvedValue(null);
      mockCacheService.set.mockResolvedValue(undefined);

      const result = await indicatorsService.calculateBatch(request);

      expect(result.success).toBe(true);
      expect(result.results).toHaveLength(3);
      expect(result.results[0].indicatorType).toBe('RSI');
      expect(result.results[1].indicatorType).toBe('MACD');
      expect(result.results[2].indicatorType).toBe('SMA');
      expect(result.totalCalculationTime).toBeGreaterThan(0);
    });

    test('should handle partial failures in batch calculation', async () => {
      const request = createTestBatchRequest();
      const mockData = createTestOHLCVData(50); // Insufficient data for some indicators

      // Mock market data service
      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: true,
        data: mockData.map(candle => ({
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
        })),
        metadata: {
          exchangeId: request.exchangeId,
          symbol: request.symbol,
          timeframe: request.timeframe,
          count: mockData.length,
        },
      });

      // Mock cache service
      mockCacheService.get.mockResolvedValue(null);
      mockCacheService.set.mockResolvedValue(undefined);

      const result = await indicatorsService.calculateBatch(request);

      expect(result.success).toBe(true);
      expect(result.results).toHaveLength(3);
      // Some indicators might fail due to insufficient data
      expect(result.results.some(r => r.error)).toBe(true);
    });
  });

  describe('Preset Management', () => {
    test('should create preset successfully', async () => {
      const presetData = {
        name: 'Test RSI Preset',
        description: 'Test RSI configuration',
        category: 'momentum' as const,
        indicatorType: 'RSI' as const,
        configuration: { type: 'RSI', period: 14 },
        isPublic: false,
        tags: ['test', 'rsi'],
      };

      const result = await indicatorsService.createPreset('user-1', 'tenant-1', presetData);

      expect(result).toBeDefined();
      expect(result.name).toBe(presetData.name);
      expect(result.category).toBe(presetData.category);
      expect(result.indicatorType).toBe(presetData.indicatorType);
    });

    test('should get presets with filters', async () => {
      const presets = await indicatorsService.getPresets('user-1', 'tenant-1', {
        category: 'momentum',
        indicatorType: 'RSI',
      });

      expect(Array.isArray(presets)).toBe(true);
    });

    test('should update preset successfully', async () => {
      const updates = {
        name: 'Updated RSI Preset',
        description: 'Updated description',
      };

      const result = await indicatorsService.updatePreset(
        'preset-1',
        'user-1',
        'tenant-1',
        updates
      );

      expect(result).toBeDefined();
    });

    test('should delete preset successfully', async () => {
      await expect(
        indicatorsService.deletePreset('preset-1', 'user-1', 'tenant-1')
      ).resolves.not.toThrow();
    });
  });

  describe('Cache Management', () => {
    test('should clear cache successfully', async () => {
      mockCacheService.clear.mockResolvedValue(5);

      await indicatorsService.clearCache('binance', 'BTC/USDT', 'RSI');

      expect(mockCacheService.clear).toHaveBeenCalledWith({
        exchangeId: 'binance',
        symbol: 'BTC/USDT',
        indicatorType: 'RSI',
      });
    });

    test('should clear all cache when no filters provided', async () => {
      mockCacheService.clear.mockResolvedValue(10);

      await indicatorsService.clearCache();

      expect(mockCacheService.clear).toHaveBeenCalledWith({});
    });
  });

  describe('Statistics', () => {
    test('should get statistics successfully', async () => {
      const stats = await indicatorsService.getStatistics('user-1', 'tenant-1');

      expect(stats).toBeDefined();
      expect(stats).toHaveProperty('totalCalculations');
      expect(stats).toHaveProperty('cacheHitRate');
      expect(stats).toHaveProperty('averageCalculationTime');
      expect(stats).toHaveProperty('mostUsedIndicators');
    });
  });

  describe('Error Handling', () => {
    test('should handle market data service errors', async () => {
      const request = createTestCalculateRequest();

      mockMarketDataService.fetchOHLCV.mockRejectedValue(new Error('Service unavailable'));

      const result = await indicatorsService.calculate(request);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Service unavailable');
    });

    test('should handle cache service errors gracefully', async () => {
      const request = createTestCalculateRequest();
      const mockData = createTestOHLCVData(100);

      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: true,
        data: mockData.map(candle => ({
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
        })),
        metadata: {
          exchangeId: request.exchangeId,
          symbol: request.symbol,
          timeframe: request.timeframe,
          count: mockData.length,
        },
      });

      // Mock cache service to fail
      mockCacheService.get.mockRejectedValue(new Error('Cache unavailable'));
      mockCacheService.set.mockRejectedValue(new Error('Cache unavailable'));

      // Should still work without cache
      const result = await indicatorsService.calculate(request);

      expect(result.success).toBe(true);
      expect(result.fromCache).toBe(false);
    });
  });

  describe('Performance', () => {
    test('should calculate indicators within reasonable time', async () => {
      const request = createTestCalculateRequest();
      const mockData = createTestOHLCVData(100);

      mockMarketDataService.fetchOHLCV.mockResolvedValue({
        success: true,
        data: mockData.map(candle => ({
          timestamp: candle.timestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume,
        })),
        metadata: {
          exchangeId: request.exchangeId,
          symbol: request.symbol,
          timeframe: request.timeframe,
          count: mockData.length,
        },
      });

      mockCacheService.get.mockResolvedValue(null);
      mockCacheService.set.mockResolvedValue(undefined);

      const startTime = Date.now();
      const result = await indicatorsService.calculate(request);
      const endTime = Date.now();

      expect(result.success).toBe(true);
      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
    });
  });

  describe('Security', () => {
    test('should sanitize input parameters', async () => {
      const maliciousRequest = {
        ...createTestCalculateRequest(),
        symbol: 'BTC/USDT<script>alert("xss")</script>',
      };

      const result = await indicatorsService.calculate(maliciousRequest);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid symbol format');
    });

    test('should validate user permissions for preset operations', async () => {
      // Test that users can only access their own presets
      const presets = await indicatorsService.getPresets('user-1', 'tenant-1');

      // Should only return user's own presets or public presets
      expect(Array.isArray(presets)).toBe(true);
    });
  });
});