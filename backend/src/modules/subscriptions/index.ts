/**
 * Subscriptions Module
 * Complete subscription management system with plans, quotas, and usage tracking
 * Integrates with centralized notification system for billing notifications
 */

// Export all services
export * from './services';

// Export all routes
export { publicSubscriptionRoutes } from './routes/public.routes';
export { authenticatedSubscriptionRoutes } from './routes/authenticated.routes';
export { usageSubscriptionRoutes } from './routes/usage.routes';
export { adminSubscriptionRoutes } from './routes/admin.routes';
export { invoiceSubscriptionRoutes } from './routes/invoice.routes';

// Export schemas
export * from './schema/subscription-plans.schema';
export * from './schema/subscription-usage.schema';
export * from './schema/subscription-history.schema';

// Export types
export * from './types';

// Export seed data (for scripts)
export * from './seeds/subscription-plans.seed';
