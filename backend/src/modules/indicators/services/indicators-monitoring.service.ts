/**
 * Indicators Monitoring Service
 * Comprehensive monitoring and metrics for indicators module
 * 
 * @module indicators/services
 */

import { indicatorsLogger } from '../utils/logger';
import type { IndicatorType, Timeframe } from '../types/indicators.types';

/**
 * Performance metrics
 */
interface PerformanceMetrics {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  cacheHitRate: number;
  errorRate: number;
  throughput: number; // requests per minute
}

/**
 * Indicator usage metrics
 */
interface IndicatorUsageMetrics {
  type: IndicatorType;
  count: number;
  averageCalculationTime: number;
  successRate: number;
  mostUsedTimeframes: Array<{ timeframe: Timeframe; count: number }>;
  mostUsedSymbols: Array<{ symbol: string; count: number }>;
}

/**
 * System health metrics
 */
interface SystemHealthMetrics {
  memoryUsage: number;
  cpuUsage: number;
  activeConnections: number;
  queueSize: number;
  errorCount: number;
  uptime: number;
  lastError?: {
    message: string;
    timestamp: Date;
    stack?: string;
  };
}

/**
 * Alert thresholds
 */
interface AlertThresholds {
  maxResponseTime: number; // ms
  minCacheHitRate: number; // percentage
  maxErrorRate: number; // percentage
  maxMemoryUsage: number; // bytes
  maxCpuUsage: number; // percentage
}

/**
 * Monitoring configuration
 */
interface MonitoringConfig {
  enableMetrics: boolean;
  enableAlerts: boolean;
  metricsInterval: number; // seconds
  alertThresholds: AlertThresholds;
  retentionDays: number;
}

/**
 * Indicators Monitoring Service
 */
export class IndicatorsMonitoringService {
  private config: MonitoringConfig;
  private metrics: PerformanceMetrics;
  private indicatorMetrics: Map<IndicatorType, IndicatorUsageMetrics>;
  private healthMetrics: SystemHealthMetrics;
  private requestTimes: number[];
  private errorLog: Array<{ message: string; timestamp: Date; stack?: string }>;
  private startTime: Date;

  constructor(config: Partial<MonitoringConfig> = {}) {
    this.config = {
      enableMetrics: true,
      enableAlerts: true,
      metricsInterval: 60, // 1 minute
      alertThresholds: {
        maxResponseTime: 5000, // 5 seconds
        minCacheHitRate: 80, // 80%
        maxErrorRate: 5, // 5%
        maxMemoryUsage: 1024 * 1024 * 1024, // 1GB
        maxCpuUsage: 80, // 80%
      },
      retentionDays: 30,
      ...config,
    };

    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0,
      p95ResponseTime: 0,
      p99ResponseTime: 0,
      cacheHitRate: 0,
      errorRate: 0,
      throughput: 0,
    };

    this.indicatorMetrics = new Map();
    this.healthMetrics = {
      memoryUsage: 0,
      cpuUsage: 0,
      activeConnections: 0,
      queueSize: 0,
      errorCount: 0,
      uptime: 0,
    };

    this.requestTimes = [];
    this.errorLog = [];
    this.startTime = new Date();

    if (this.config.enableMetrics) {
      this.startMetricsCollection();
    }
  }

  /**
   * Record request metrics
   */
  recordRequest(
    indicatorType: IndicatorType,
    timeframe: Timeframe,
    symbol: string,
    responseTime: number,
    success: boolean,
    fromCache: boolean
  ): void {
    if (!this.config.enableMetrics) return;

    // Update performance metrics
    this.metrics.totalRequests++;
    if (success) {
      this.metrics.successfulRequests++;
    } else {
      this.metrics.failedRequests++;
    }

    // Update response time metrics
    this.requestTimes.push(responseTime);
    if (this.requestTimes.length > 1000) {
      this.requestTimes = this.requestTimes.slice(-1000); // Keep last 1000 requests
    }

    this.updateResponseTimeMetrics();

    // Update cache hit rate
    if (fromCache) {
      this.metrics.cacheHitRate = (this.metrics.cacheHitRate * (this.metrics.totalRequests - 1) + 100) / this.metrics.totalRequests;
    } else {
      this.metrics.cacheHitRate = (this.metrics.cacheHitRate * (this.metrics.totalRequests - 1)) / this.metrics.totalRequests;
    }

    // Update error rate
    this.metrics.errorRate = (this.metrics.failedRequests / this.metrics.totalRequests) * 100;

    // Update throughput (requests per minute)
    const now = Date.now();
    const oneMinuteAgo = now - 60000;
    const recentRequests = this.requestTimes.filter(time => time > oneMinuteAgo);
    this.metrics.throughput = recentRequests.length;

    // Update indicator-specific metrics
    this.updateIndicatorMetrics(indicatorType, timeframe, symbol, responseTime, success);

    // Check for alerts
    if (this.config.enableAlerts) {
      this.checkAlerts();
    }
  }

  /**
   * Record error
   */
  recordError(error: Error, context?: any): void {
    if (!this.config.enableMetrics) return;

    this.healthMetrics.errorCount++;
    this.healthMetrics.lastError = {
      message: error.message,
      timestamp: new Date(),
      stack: error.stack,
    };

    this.errorLog.push({
      message: error.message,
      timestamp: new Date(),
      stack: error.stack,
    });

    // Keep only last 100 errors
    if (this.errorLog.length > 100) {
      this.errorLog = this.errorLog.slice(-100);
    }

    indicatorsLogger.error('Error recorded in monitoring', {
      error: error.message,
      context,
      errorCount: this.healthMetrics.errorCount,
    });
  }

  /**
   * Get performance metrics
   */
  getPerformanceMetrics(): PerformanceMetrics {
    return { ...this.metrics };
  }

  /**
   * Get indicator usage metrics
   */
  getIndicatorMetrics(): IndicatorUsageMetrics[] {
    return Array.from(this.indicatorMetrics.values());
  }

  /**
   * Get system health metrics
   */
  getHealthMetrics(): SystemHealthMetrics {
    this.updateHealthMetrics();
    return { ...this.healthMetrics };
  }

  /**
   * Get comprehensive dashboard data
   */
  getDashboardData(): {
    performance: PerformanceMetrics;
    indicators: IndicatorUsageMetrics[];
    health: SystemHealthMetrics;
    alerts: any[];
    trends: any;
  } {
    return {
      performance: this.getPerformanceMetrics(),
      indicators: this.getIndicatorMetrics(),
      health: this.getHealthMetrics(),
      alerts: this.getActiveAlerts(),
      trends: this.getTrends(),
    };
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0,
      p95ResponseTime: 0,
      p99ResponseTime: 0,
      cacheHitRate: 0,
      errorRate: 0,
      throughput: 0,
    };

    this.indicatorMetrics.clear();
    this.requestTimes = [];
    this.errorLog = [];
    this.startTime = new Date();

    indicatorsLogger.info('Metrics reset');
  }

  /**
   * Update response time metrics
   */
  private updateResponseTimeMetrics(): void {
    if (this.requestTimes.length === 0) return;

    const sorted = [...this.requestTimes].sort((a, b) => a - b);
    const len = sorted.length;

    // Calculate average
    this.metrics.averageResponseTime = sorted.reduce((sum, time) => sum + time, 0) / len;

    // Calculate percentiles
    this.metrics.p95ResponseTime = sorted[Math.floor(len * 0.95)];
    this.metrics.p99ResponseTime = sorted[Math.floor(len * 0.99)];
  }

  /**
   * Update indicator-specific metrics
   */
  private updateIndicatorMetrics(
    indicatorType: IndicatorType,
    timeframe: Timeframe,
    symbol: string,
    responseTime: number,
    success: boolean
  ): void {
    let metrics = this.indicatorMetrics.get(indicatorType);
    
    if (!metrics) {
      metrics = {
        type: indicatorType,
        count: 0,
        averageCalculationTime: 0,
        successRate: 0,
        mostUsedTimeframes: [],
        mostUsedSymbols: [],
      };
      this.indicatorMetrics.set(indicatorType, metrics);
    }

    // Update count
    metrics.count++;

    // Update average calculation time
    metrics.averageCalculationTime = (metrics.averageCalculationTime * (metrics.count - 1) + responseTime) / metrics.count;

    // Update success rate
    const successfulCount = metrics.count * (metrics.successRate / 100) + (success ? 1 : 0);
    metrics.successRate = (successfulCount / metrics.count) * 100;

    // Update timeframe usage
    const timeframeEntry = metrics.mostUsedTimeframes.find(t => t.timeframe === timeframe);
    if (timeframeEntry) {
      timeframeEntry.count++;
    } else {
      metrics.mostUsedTimeframes.push({ timeframe, count: 1 });
    }

    // Update symbol usage
    const symbolEntry = metrics.mostUsedSymbols.find(s => s.symbol === symbol);
    if (symbolEntry) {
      symbolEntry.count++;
    } else {
      metrics.mostUsedSymbols.push({ symbol, count: 1 });
    }

    // Sort and keep top 10
    metrics.mostUsedTimeframes.sort((a, b) => b.count - a.count);
    metrics.mostUsedTimeframes = metrics.mostUsedTimeframes.slice(0, 10);

    metrics.mostUsedSymbols.sort((a, b) => b.count - a.count);
    metrics.mostUsedSymbols = metrics.mostUsedSymbols.slice(0, 10);
  }

  /**
   * Update health metrics
   */
  private updateHealthMetrics(): void {
    // In a real implementation, you would get actual system metrics
    this.healthMetrics.uptime = Date.now() - this.startTime.getTime();
    this.healthMetrics.memoryUsage = process.memoryUsage().heapUsed;
    this.healthMetrics.cpuUsage = 0; // Would need actual CPU monitoring
    this.healthMetrics.activeConnections = 0; // Would need actual connection monitoring
    this.healthMetrics.queueSize = 0; // Would need actual queue monitoring
  }

  /**
   * Check for alerts
   */
  private checkAlerts(): void {
    const alerts: any[] = [];

    // Check response time alert
    if (this.metrics.averageResponseTime > this.config.alertThresholds.maxResponseTime) {
      alerts.push({
        type: 'high_response_time',
        severity: 'warning',
        message: `Average response time (${this.metrics.averageResponseTime}ms) exceeds threshold (${this.config.alertThresholds.maxResponseTime}ms)`,
        timestamp: new Date(),
      });
    }

    // Check cache hit rate alert
    if (this.metrics.cacheHitRate < this.config.alertThresholds.minCacheHitRate) {
      alerts.push({
        type: 'low_cache_hit_rate',
        severity: 'warning',
        message: `Cache hit rate (${this.metrics.cacheHitRate.toFixed(2)}%) below threshold (${this.config.alertThresholds.minCacheHitRate}%)`,
        timestamp: new Date(),
      });
    }

    // Check error rate alert
    if (this.metrics.errorRate > this.config.alertThresholds.maxErrorRate) {
      alerts.push({
        type: 'high_error_rate',
        severity: 'critical',
        message: `Error rate (${this.metrics.errorRate.toFixed(2)}%) exceeds threshold (${this.config.alertThresholds.maxErrorRate}%)`,
        timestamp: new Date(),
      });
    }

    // Check memory usage alert
    if (this.healthMetrics.memoryUsage > this.config.alertThresholds.maxMemoryUsage) {
      alerts.push({
        type: 'high_memory_usage',
        severity: 'warning',
        message: `Memory usage (${this.healthMetrics.memoryUsage} bytes) exceeds threshold (${this.config.alertThresholds.maxMemoryUsage} bytes)`,
        timestamp: new Date(),
      });
    }

    // Log alerts
    alerts.forEach(alert => {
      indicatorsLogger.warn(`Alert triggered: ${alert.type}`, alert);
    });
  }

  /**
   * Get active alerts
   */
  private getActiveAlerts(): any[] {
    // In a real implementation, you would return active alerts
    return [];
  }

  /**
   * Get trends data
   */
  private getTrends(): any {
    // In a real implementation, you would return trend data
    return {
      requestsOverTime: [],
      responseTimeOverTime: [],
      errorRateOverTime: [],
    };
  }

  /**
   * Start metrics collection
   */
  private startMetricsCollection(): void {
    setInterval(() => {
      this.updateHealthMetrics();
      this.cleanupOldData();
    }, this.config.metricsInterval * 1000);

    indicatorsLogger.info('Metrics collection started', {
      interval: this.config.metricsInterval,
    });
  }

  /**
   * Clean up old data
   */
  private cleanupOldData(): void {
    const cutoffTime = new Date(Date.now() - this.config.retentionDays * 24 * 60 * 60 * 1000);
    
    // Clean up error log
    this.errorLog = this.errorLog.filter(error => error.timestamp > cutoffTime);
    
    // Clean up request times (keep last 1000)
    if (this.requestTimes.length > 1000) {
      this.requestTimes = this.requestTimes.slice(-1000);
    }
  }
}

/**
 * Export singleton instance
 */
export const indicatorsMonitoringService = new IndicatorsMonitoringService();
export default indicatorsMonitoringService;