/**
 * Rate Limiting Module
 * Sistema de rate limiting com Redis para proteção de API
 * Enhanced with security, performance, and multi-tenancy support
 */

// Original Routes (Legacy)
export { rateLimitRoutes } from './routes/rate-limit.routes';

// Enhanced Routes (Recommended)
export { enhancedRateLimitRoutes } from './routes/enhanced-rate-limit.routes';

// Original Middleware (Legacy)
export { rateLimitMiddleware } from './middleware/rate-limit.middleware';

// Enhanced Middleware (Recommended)
export { enhancedRateLimitMiddleware, createSpecializedRateLimitMiddleware } from './middleware/enhanced-rate-limit.middleware';

// Original Services (Legacy)
export { rateLimitService } from './services/rate-limit.service';

// Enhanced Services (Recommended)
export { enhancedRateLimitService } from './services/enhanced-rate-limit.service';

// Types
export * from './types/rate-limit.types';
