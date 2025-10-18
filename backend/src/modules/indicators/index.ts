/**
 * Indicators Module
 * Central export point for all indicator functionality
 *
 * @module indicators
 */

// Types - Export from indicators-full.types (106 indicators)
export * from './types/indicators-full.types';

// Export specific configs from indicators.types (avoid duplicates)
export type {
  RSIConfig,
  RSIResult,
  MACDConfig,
  MACDResult,
  StochasticConfig,
  StochasticResult,
  CCIConfig,
  CCIResult,
  ROCConfig,
  ROCResult,
  MFIConfig,
  MFIResult,
  SMAConfig,
  SMAResult,
  EMAConfig,
  EMAResult,
  WMAConfig,
  WMAResult,
  ADXConfig,
  ADXResult,
  ParabolicSARConfig,
  ParabolicSARResult,
  BollingerBandsConfig,
  BollingerBandsResult,
  ATRConfig,
  ATRResult,
  KeltnerConfig,
  KeltnerResult,
  StandardDevConfig,
  StandardDevResult,
  OBVConfig,
  OBVResult,
  VWAPConfig,
  VWAPResult,
  ADLConfig,
  ADLResult,
  IndicatorPreset,
  CreatePresetRequest,
  UpdatePresetRequest,
  CachedIndicator,
  CalculateIndicatorRequest,
  BatchCalculateRequest,
  IndicatorCalculationResponse,
  BatchCalculationResponse,
  IndicatorStatistics,
  IIndicatorService,
} from './types/indicators.types';

// Schema
export * from './schema/indicators.schema';

// Utilities - Calculator V2 (106 indicators)
export * from './utils/calculator-v2';

// Presets
export * from './presets/indicator-presets';

// Services
export * from './services/indicators.service';
export * from './services/indicator-factory.service';

// Routes
export * from './routes/indicators.routes';
export * from './routes/indicators-advanced.routes';

// Contracts
export * from './contracts/market-data.contract';

// Services
export * from './services/indicators-cache.service';
export * from './services/indicators-monitoring.service';

// Utils
export * from './utils/logger';

// Note: Rate limiting is handled by the main rate-limiting module
