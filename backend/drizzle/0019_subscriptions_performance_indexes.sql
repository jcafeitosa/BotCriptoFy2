-- Migration: Add Performance Indexes to Subscriptions Module
-- Purpose: Optimize query performance for subscription-related tables
-- Created: 2025-10-18

-- ============================================
-- SUBSCRIPTION_PLANS INDEXES
-- ============================================

-- Index for slug lookups (frequently used in API)
CREATE INDEX IF NOT EXISTS "subscription_plans_slug_idx" ON "subscription_plans"("slug");

-- Index for active/public plan queries (used in pricing page)
CREATE INDEX IF NOT EXISTS "subscription_plans_active_public_idx" ON "subscription_plans"("is_active", "is_public");

-- Index for featured plan lookup
CREATE INDEX IF NOT EXISTS "subscription_plans_featured_idx" ON "subscription_plans"("is_featured", "is_active");

-- Index for sorting by sort_order
CREATE INDEX IF NOT EXISTS "subscription_plans_sort_order_idx" ON "subscription_plans"("sort_order");

-- ============================================
-- SUBSCRIPTION_FEATURES INDEXES
-- ============================================

-- Index for slug lookups
CREATE INDEX IF NOT EXISTS "subscription_features_slug_idx" ON "subscription_features"("slug");

-- Index for category filtering
CREATE INDEX IF NOT EXISTS "subscription_features_category_idx" ON "subscription_features"("category");

-- Index for core/premium/enterprise filtering
CREATE INDEX IF NOT EXISTS "subscription_features_type_idx" ON "subscription_features"("is_core", "is_premium", "is_enterprise");

-- ============================================
-- TENANT_SUBSCRIPTION_PLANS INDEXES
-- ============================================

-- Composite index for tenant lookup (most frequent query)
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_tenant_status_idx" ON "tenant_subscription_plans"("tenant_id", "status");

-- Index for Stripe subscription lookups (webhook processing)
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_stripe_sub_idx" ON "tenant_subscription_plans"("stripe_subscription_id");

-- Index for Stripe customer lookups
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_stripe_customer_idx" ON "tenant_subscription_plans"("stripe_customer_id");

-- Index for trial end date (for expiration jobs)
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_trial_end_idx" ON "tenant_subscription_plans"("trial_end") WHERE "status" = 'trialing';

-- Index for period end (for renewal jobs)
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_period_end_idx" ON "tenant_subscription_plans"("current_period_end") WHERE "status" = 'active';

-- Index for plan_id (analytics queries)
CREATE INDEX IF NOT EXISTS "tenant_subscription_plans_plan_idx" ON "tenant_subscription_plans"("plan_id", "status");

-- ============================================
-- SUBSCRIPTION_USAGE INDEXES
-- ============================================

-- Composite index for tenant + month lookups (most frequent)
CREATE INDEX IF NOT EXISTS "subscription_usage_tenant_month_idx" ON "subscription_usage"("tenant_id", "usage_month");

-- Index for date range queries
CREATE INDEX IF NOT EXISTS "subscription_usage_date_idx" ON "subscription_usage"("usage_date");

-- Index for plan analytics
CREATE INDEX IF NOT EXISTS "subscription_usage_plan_month_idx" ON "subscription_usage"("plan_id", "usage_month");

-- ============================================
-- SUBSCRIPTION_USAGE_EVENTS INDEXES
-- ============================================

-- Composite index for tenant event lookups
CREATE INDEX IF NOT EXISTS "subscription_usage_events_tenant_time_idx" ON "subscription_usage_events"("tenant_id", "event_time" DESC);

-- Index for event type filtering
CREATE INDEX IF NOT EXISTS "subscription_usage_events_type_idx" ON "subscription_usage_events"("event_type", "event_time" DESC);

-- Index for event category filtering
CREATE INDEX IF NOT EXISTS "subscription_usage_events_category_idx" ON "subscription_usage_events"("event_category", "event_time" DESC);

-- Index for status filtering (blocked events)
CREATE INDEX IF NOT EXISTS "subscription_usage_events_status_idx" ON "subscription_usage_events"("status", "event_time" DESC);

-- Index for user activity tracking
CREATE INDEX IF NOT EXISTS "subscription_usage_events_user_idx" ON "subscription_usage_events"("user_id", "event_time" DESC) WHERE "user_id" IS NOT NULL;

-- Index for resource tracking
CREATE INDEX IF NOT EXISTS "subscription_usage_events_resource_idx" ON "subscription_usage_events"("resource_type", "resource_id");

-- ============================================
-- SUBSCRIPTION_QUOTAS INDEXES
-- ============================================

-- Composite index for tenant + quota type lookups (most frequent)
CREATE INDEX IF NOT EXISTS "subscription_quotas_tenant_type_idx" ON "subscription_quotas"("tenant_id", "quota_type");

-- Index for exceeded quotas (monitoring/alerts)
CREATE INDEX IF NOT EXISTS "subscription_quotas_exceeded_idx" ON "subscription_quotas"("is_exceeded") WHERE "is_exceeded" = true;

-- Index for soft limit reached (warnings)
CREATE INDEX IF NOT EXISTS "subscription_quotas_soft_limit_idx" ON "subscription_quotas"("soft_limit_reached") WHERE "soft_limit_reached" = true;

-- Index for reset jobs
CREATE INDEX IF NOT EXISTS "subscription_quotas_reset_idx" ON "subscription_quotas"("next_reset_at") WHERE "next_reset_at" < NOW() + INTERVAL '1 hour';

-- ============================================
-- SUBSCRIPTION_HISTORY INDEXES
-- ============================================

-- Composite index for tenant history lookups
CREATE INDEX IF NOT EXISTS "subscription_history_tenant_time_idx" ON "subscription_history"("tenant_id", "event_time" DESC);

-- Index for event type filtering
CREATE INDEX IF NOT EXISTS "subscription_history_event_type_idx" ON "subscription_history"("event_type", "event_time" DESC);

-- Index for Stripe event lookups (webhook deduplication)
CREATE INDEX IF NOT EXISTS "subscription_history_stripe_event_idx" ON "subscription_history"("stripe_event_id") WHERE "stripe_event_id" IS NOT NULL;

-- Index for failed events (error monitoring)
CREATE INDEX IF NOT EXISTS "subscription_history_failed_idx" ON "subscription_history"("is_success", "event_time" DESC) WHERE "is_success" = false;

-- Index for plan transitions (analytics)
CREATE INDEX IF NOT EXISTS "subscription_history_plan_transitions_idx" ON "subscription_history"("previous_plan_id", "plan_id") WHERE "previous_plan_id" IS NOT NULL;

-- ============================================
-- SUBSCRIPTION_INVOICES INDEXES
-- ============================================

-- Index for Stripe invoice lookups
CREATE INDEX IF NOT EXISTS "subscription_invoices_stripe_invoice_idx" ON "subscription_invoices"("stripe_invoice_id");

-- Composite index for tenant invoice history
CREATE INDEX IF NOT EXISTS "subscription_invoices_tenant_created_idx" ON "subscription_invoices"("tenant_id", "created_at" DESC);

-- Index for status filtering
CREATE INDEX IF NOT EXISTS "subscription_invoices_status_idx" ON "subscription_invoices"("status", "created_at" DESC);

-- Index for unpaid invoices (payment retry jobs)
CREATE INDEX IF NOT EXISTS "subscription_invoices_unpaid_idx" ON "subscription_invoices"("paid", "due_date") WHERE "paid" = false;

-- Index for Stripe subscription lookups
CREATE INDEX IF NOT EXISTS "subscription_invoices_stripe_sub_idx" ON "subscription_invoices"("stripe_subscription_id");

-- ============================================
-- SUBSCRIPTION_NOTIFICATIONS INDEXES
-- ============================================

-- Composite index for tenant unread notifications
CREATE INDEX IF NOT EXISTS "subscription_notifications_tenant_read_idx" ON "subscription_notifications"("tenant_id", "is_read", "created_at" DESC);

-- Index for user notifications
CREATE INDEX IF NOT EXISTS "subscription_notifications_user_idx" ON "subscription_notifications"("user_id", "created_at" DESC) WHERE "user_id" IS NOT NULL;

-- Index for notification type
CREATE INDEX IF NOT EXISTS "subscription_notifications_type_idx" ON "subscription_notifications"("notification_type", "created_at" DESC);

-- Index for unsent notifications (delivery queue)
CREATE INDEX IF NOT EXISTS "subscription_notifications_unsent_idx" ON "subscription_notifications"("is_sent", "created_at") WHERE "is_sent" = false;

-- Index for priority filtering
CREATE INDEX IF NOT EXISTS "subscription_notifications_priority_idx" ON "subscription_notifications"("priority", "created_at" DESC);

-- Index for expired notifications cleanup
CREATE INDEX IF NOT EXISTS "subscription_notifications_expires_idx" ON "subscription_notifications"("expires_at") WHERE "expires_at" IS NOT NULL;

-- ============================================
-- COMMENTS
-- ============================================

COMMENT ON INDEX "subscription_plans_slug_idx" IS 'Optimize plan lookups by slug (e.g., free, pro, enterprise)';
COMMENT ON INDEX "tenant_subscription_plans_tenant_status_idx" IS 'Optimize active subscription lookups per tenant';
COMMENT ON INDEX "subscription_usage_events_tenant_time_idx" IS 'Optimize usage event history queries';
COMMENT ON INDEX "subscription_quotas_tenant_type_idx" IS 'Optimize real-time quota checks';
COMMENT ON INDEX "subscription_history_tenant_time_idx" IS 'Optimize subscription audit trail queries';
COMMENT ON INDEX "subscription_invoices_tenant_created_idx" IS 'Optimize invoice history pagination';
COMMENT ON INDEX "subscription_notifications_tenant_read_idx" IS 'Optimize unread notification counts';
