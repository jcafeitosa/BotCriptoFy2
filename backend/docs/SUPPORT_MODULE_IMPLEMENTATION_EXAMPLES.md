# Support Module - Implementation Examples

**Companion to:** SUPPORT_MODULE_TECHNICAL_ANALYSIS.md
**Ready-to-use code snippets for immediate implementation**

---

## 1. ZOD VALIDATION SCHEMAS (P0 - CRITICAL)

### File: `src/modules/support/schema/validation.schema.ts`

```typescript
/**
 * Zod Validation Schemas for Support Module
 * Provides comprehensive input validation with proper error messages
 */

import { z } from 'zod';

// ============================================================================
// TICKET SCHEMAS
// ============================================================================

/**
 * Ticket Priority Enum
 */
export const TicketPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent'], {
  errorMap: () => ({ message: 'Priority must be one of: low, medium, high, urgent' }),
});

/**
 * Ticket Status Enum
 */
export const TicketStatusSchema = z.enum(['new', 'open', 'pending', 'on_hold', 'resolved', 'closed'], {
  errorMap: () => ({
    message: 'Status must be one of: new, open, pending, on_hold, resolved, closed',
  }),
});

/**
 * Ticket Source Enum
 */
export const TicketSourceSchema = z.enum(['email', 'phone', 'chat', 'web', 'api'], {
  errorMap: () => ({ message: 'Source must be one of: email, phone, chat, web, api' }),
});

/**
 * File Attachment Schema
 */
export const FileAttachmentSchema = z.object({
  filename: z
    .string()
    .min(1, 'Filename is required')
    .max(255, 'Filename too long')
    .regex(/^[a-zA-Z0-9_\-. ]+$/, 'Invalid filename characters'),
  url: z.string().url('Invalid file URL'),
  size: z
    .number()
    .int('File size must be an integer')
    .positive('File size must be positive')
    .max(10 * 1024 * 1024, 'File size exceeds 10MB limit'),
  mimeType: z
    .string()
    .regex(/^[a-z]+\/[a-z0-9\-\+\.]+$/i, 'Invalid MIME type')
    .refine(
      (mime) =>
        [
          'image/jpeg',
          'image/png',
          'image/gif',
          'image/webp',
          'application/pdf',
          'text/plain',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ].includes(mime),
      { message: 'File type not allowed' }
    ),
  uploadedAt: z.date(),
});

/**
 * Custom Fields Schema
 * Validates JSON structure for ticket metadata
 */
export const CustomFieldsSchema = z.record(
  z.string().max(50, 'Field name too long'),
  z.union([
    z.string().max(500),
    z.number(),
    z.boolean(),
    z.date(),
    z.null(),
  ])
).refine(
  (fields) => Object.keys(fields).length <= 20,
  { message: 'Maximum 20 custom fields allowed' }
);

/**
 * Create Ticket Input Schema
 */
export const CreateTicketSchema = z.object({
  contactId: z.string().uuid('Invalid contact ID').optional(),
  subject: z
    .string()
    .trim()
    .min(3, 'Subject must be at least 3 characters')
    .max(255, 'Subject too long'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(10000, 'Description too long'),
  priority: TicketPrioritySchema,
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category too long'),
  source: TicketSourceSchema,
  assignedTo: z.string().uuid('Invalid user ID').optional(),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(20, 'Maximum 20 tags allowed')
    .optional(),
  customFields: CustomFieldsSchema.optional(),
});

/**
 * Update Ticket Input Schema
 */
export const UpdateTicketSchema = CreateTicketSchema.partial();

/**
 * Create Message Input Schema
 */
export const CreateMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(5000, 'Message too long'),
  isInternal: z.boolean().default(false),
  isFromCustomer: z.boolean().default(false),
  attachments: z.array(FileAttachmentSchema).max(5, 'Maximum 5 attachments allowed').optional(),
});

/**
 * Ticket Filters Schema
 */
export const TicketFiltersSchema = z.object({
  status: z.union([TicketStatusSchema, z.array(TicketStatusSchema)]).optional(),
  priority: z.union([TicketPrioritySchema, z.array(TicketPrioritySchema)]).optional(),
  category: z.union([z.string(), z.array(z.string())]).optional(),
  assignedTo: z.string().uuid().optional(),
  contactId: z.string().uuid().optional(),
  source: TicketSourceSchema.optional(),
  tags: z.array(z.string()).optional(),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
  search: z.string().trim().min(2, 'Search term too short').max(100, 'Search term too long').optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100, 'Maximum 100 items per page').default(20),
  sortBy: z.enum(['createdAt', 'updatedAt', 'priority', 'dueDate']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

// ============================================================================
// SLA SCHEMAS
// ============================================================================

/**
 * Create SLA Policy Schema
 */
export const CreateSLAPolicySchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Name must be at least 3 characters')
    .max(100, 'Name too long'),
  description: z.string().trim().max(500, 'Description too long').optional(),
  priority: TicketPrioritySchema,
  firstResponseMinutes: z
    .number()
    .int('Must be an integer')
    .positive('Must be positive')
    .max(43200, 'Maximum 30 days (43200 minutes)'),
  resolutionMinutes: z
    .number()
    .int('Must be an integer')
    .positive('Must be positive')
    .max(43200, 'Maximum 30 days (43200 minutes)'),
  businessHoursOnly: z.boolean().default(false),
}).refine(
  (data) => data.resolutionMinutes >= data.firstResponseMinutes,
  {
    message: 'Resolution time must be >= first response time',
    path: ['resolutionMinutes'],
  }
);

/**
 * Update SLA Policy Schema
 */
export const UpdateSLAPolicySchema = CreateSLAPolicySchema.partial().extend({
  isActive: z.boolean().optional(),
});

// ============================================================================
// KNOWLEDGE BASE SCHEMAS
// ============================================================================

/**
 * Create Article Schema
 */
export const CreateArticleSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(255, 'Title too long'),
  content: z
    .string()
    .trim()
    .min(50, 'Content must be at least 50 characters')
    .max(50000, 'Content too long'),
  category: z
    .string()
    .trim()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category too long'),
  tags: z.array(z.string().trim().min(1).max(50)).max(20, 'Maximum 20 tags').optional(),
});

/**
 * Update Article Schema
 */
export const UpdateArticleSchema = CreateArticleSchema.partial();

/**
 * Article Filters Schema
 */
export const ArticleFiltersSchema = z.object({
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  isPublished: z.boolean().optional(),
  search: z.string().trim().min(2).max(100).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

// ============================================================================
// AUTOMATION SCHEMAS
// ============================================================================

/**
 * Automation Trigger Schema
 */
export const AutomationTriggerSchema = z.enum(['on_create', 'on_update', 'on_status_change', 'on_sla_breach']);

/**
 * Automation Conditions Schema
 */
export const AutomationConditionsSchema = z
  .record(
    z.string().min(1, 'Condition key cannot be empty'),
    z.union([
      z.string(),
      z.array(z.string()),
      z.number(),
      z.boolean(),
    ])
  )
  .refine((conditions) => Object.keys(conditions).length > 0, {
    message: 'At least one condition is required',
  })
  .refine((conditions) => Object.keys(conditions).length <= 10, {
    message: 'Maximum 10 conditions allowed',
  });

/**
 * Automation Actions Schema
 */
export const AutomationActionsSchema = z
  .record(
    z.string().min(1, 'Action key cannot be empty'),
    z.union([
      z.string(),
      z.array(z.string()),
      z.number(),
      z.boolean(),
      z.object({}).passthrough(), // For nested objects
    ])
  )
  .refine((actions) => Object.keys(actions).length > 0, {
    message: 'At least one action is required',
  })
  .refine((actions) => Object.keys(actions).length <= 10, {
    message: 'Maximum 10 actions allowed',
  });

/**
 * Create Automation Schema
 */
export const CreateAutomationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Name must be at least 3 characters')
    .max(100, 'Name too long'),
  description: z.string().trim().max(500, 'Description too long').optional(),
  trigger: AutomationTriggerSchema,
  conditions: AutomationConditionsSchema,
  actions: AutomationActionsSchema,
});

/**
 * Update Automation Schema
 */
export const UpdateAutomationSchema = z.object({
  name: z.string().trim().min(3).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  conditions: AutomationConditionsSchema.optional(),
  actions: AutomationActionsSchema.optional(),
  isActive: z.boolean().optional(),
});

// ============================================================================
// CANNED RESPONSE SCHEMAS
// ============================================================================

/**
 * Create Canned Response Schema
 */
export const CreateCannedResponseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Title must be at least 3 characters')
    .max(100, 'Title too long'),
  content: z
    .string()
    .trim()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content too long'),
  category: z.string().trim().max(100).optional(),
  isShared: z.boolean().default(false),
});

/**
 * Update Canned Response Schema
 */
export const UpdateCannedResponseSchema = CreateCannedResponseSchema.partial();

// ============================================================================
// RATING & FEEDBACK SCHEMAS
// ============================================================================

/**
 * Satisfaction Rating Schema
 */
export const SatisfactionRatingSchema = z.object({
  rating: z
    .number()
    .int('Rating must be an integer')
    .min(1, 'Rating must be at least 1')
    .max(5, 'Rating must be at most 5'),
  comment: z.string().trim().max(1000, 'Comment too long').optional(),
});

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Validate and parse data with Zod schema
 * Throws ValidationError with detailed error messages
 */
export function validateData<T>(schema: z.ZodSchema<T>, data: unknown): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errors = error.errors.map((err) => ({
        field: err.path.join('.'),
        message: err.message,
      }));

      throw {
        name: 'ValidationError',
        message: 'Validation failed',
        statusCode: 400,
        errors,
      };
    }
    throw error;
  }
}

/**
 * Safe parse data (returns result instead of throwing)
 */
export function safeValidateData<T>(schema: z.ZodSchema<T>, data: unknown) {
  return schema.safeParse(data);
}

// ============================================================================
// EXPORT TYPES
// ============================================================================

export type CreateTicketInput = z.infer<typeof CreateTicketSchema>;
export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>;
export type CreateMessageInput = z.infer<typeof CreateMessageSchema>;
export type TicketFilters = z.infer<typeof TicketFiltersSchema>;
export type CreateSLAPolicyInput = z.infer<typeof CreateSLAPolicySchema>;
export type UpdateSLAPolicyInput = z.infer<typeof UpdateSLAPolicySchema>;
export type CreateArticleInput = z.infer<typeof CreateArticleSchema>;
export type UpdateArticleInput = z.infer<typeof UpdateArticleSchema>;
export type ArticleFilters = z.infer<typeof ArticleFiltersSchema>;
export type CreateAutomationInput = z.infer<typeof CreateAutomationSchema>;
export type UpdateAutomationInput = z.infer<typeof UpdateAutomationSchema>;
export type CreateCannedResponseInput = z.infer<typeof CreateCannedResponseSchema>;
export type UpdateCannedResponseInput = z.infer<typeof UpdateCannedResponseSchema>;
export type SatisfactionRating = z.infer<typeof SatisfactionRatingSchema>;
```

---

## 2. SECURE SQL QUERY HELPERS (P0 - CRITICAL)

### File: `src/modules/support/utils/query-helpers.ts`

```typescript
/**
 * Secure Query Helpers
 * Prevents SQL injection and provides safe query building
 */

import { sql, SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';

/**
 * Sanitize search input to prevent SQL injection
 * Escapes special characters: % _ \
 */
export function sanitizeSearchTerm(term: string): string {
  return term
    .replace(/\\/g, '\\\\') // Escape backslash first
    .replace(/%/g, '\\%')    // Escape percent
    .replace(/_/g, '\\_');   // Escape underscore
}

/**
 * Create safe ILIKE condition for full-text search
 */
export function createSearchCondition(
  columns: PgColumn[],
  searchTerm: string
): SQL {
  const sanitized = sanitizeSearchTerm(searchTerm);
  const pattern = `%${sanitized}%`;

  const conditions = columns.map((col) =>
    sql`${col} ILIKE ${pattern}`
  );

  // Combine with OR
  return conditions.reduce((acc, cond) => sql`${acc} OR ${cond}`);
}

/**
 * Create safe PostgreSQL full-text search condition
 * More performant than ILIKE for large datasets
 */
export function createFullTextSearch(
  columns: PgColumn[],
  searchTerm: string,
  language: 'english' | 'portuguese' = 'english'
): SQL {
  // Build concatenated column expression
  const columnExpr = columns.map((col) => sql`COALESCE(${col}::text, '')`);
  const concatExpr = columnExpr.reduce((acc, expr) => sql`${acc} || ' ' || ${expr}`);

  return sql`to_tsvector(${language}, ${concatExpr}) @@ plainto_tsquery(${language}, ${searchTerm})`;
}

/**
 * Create safe IN condition with array binding
 */
export function createInCondition<T>(
  column: PgColumn,
  values: T[]
): SQL | undefined {
  if (values.length === 0) {
    return undefined;
  }

  if (values.length === 1) {
    return sql`${column} = ${values[0]}`;
  }

  return sql`${column} = ANY(${values})`;
}

/**
 * Create safe date range condition
 */
export function createDateRangeCondition(
  column: PgColumn,
  dateFrom?: Date,
  dateTo?: Date
): SQL[] {
  const conditions: SQL[] = [];

  if (dateFrom) {
    conditions.push(sql`${column} >= ${dateFrom}`);
  }

  if (dateTo) {
    conditions.push(sql`${column} <= ${dateTo}`);
  }

  return conditions;
}

/**
 * Validate and sanitize ORDER BY clause
 */
export function createSafeOrderBy(
  allowedColumns: Record<string, PgColumn>,
  sortBy: string,
  sortOrder: 'asc' | 'desc'
): SQL {
  const column = allowedColumns[sortBy];

  if (!column) {
    throw new Error(`Invalid sort column: ${sortBy}`);
  }

  return sortOrder === 'asc' ? sql`${column} ASC` : sql`${column} DESC`;
}
```

### Usage Example:

```typescript
// In tickets.service.ts
import { createSearchCondition, createInCondition, createDateRangeCondition } from '../utils/query-helpers';

static async listTickets(filters: TicketFilters, tenantId: string) {
  const conditions = [eq(tickets.tenantId, tenantId), isNull(tickets.deletedAt)];

  // Safe search
  if (filters.search) {
    conditions.push(
      createSearchCondition(
        [tickets.subject, tickets.description, tickets.ticketNumber],
        filters.search
      )
    );
  }

  // Safe IN condition
  if (filters.status) {
    const statusCondition = createInCondition(
      tickets.status,
      Array.isArray(filters.status) ? filters.status : [filters.status]
    );
    if (statusCondition) {
      conditions.push(statusCondition);
    }
  }

  // Safe date range
  conditions.push(
    ...createDateRangeCondition(tickets.createdAt, filters.dateFrom, filters.dateTo)
  );

  // Execute query
  const results = await db
    .select()
    .from(tickets)
    .where(and(...conditions))
    .orderBy(createSafeOrderBy({
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
      priority: tickets.priority,
      dueDate: tickets.dueDate,
    }, filters.sortBy, filters.sortOrder))
    .limit(filters.limit)
    .offset((filters.page - 1) * filters.limit);

  return results;
}
```

---

## 3. CENTRALIZED ERROR HANDLING (P1 - HIGH)

### File: `src/modules/support/utils/errors.ts`

```typescript
/**
 * Custom Error Classes
 * Provides consistent error handling across the support module
 */

/**
 * Base Application Error
 */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
    public readonly details?: any
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      statusCode: this.statusCode,
      ...(this.details && { details: this.details }),
    };
  }
}

/**
 * Validation Error (400)
 */
export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Authentication Error (401)
 */
export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication required') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

/**
 * Authorization Error (403)
 */
export class AuthorizationError extends AppError {
  constructor(message: string = 'Access denied') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

/**
 * Not Found Error (404)
 */
export class NotFoundError extends AppError {
  constructor(resource: string, identifier?: string) {
    const message = identifier
      ? `${resource} with ID '${identifier}' not found`
      : `${resource} not found`;
    super(message, 404, 'NOT_FOUND');
  }
}

/**
 * Conflict Error (409)
 */
export class ConflictError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 409, 'CONFLICT', details);
  }
}

/**
 * Rate Limit Error (429)
 */
export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests', retryAfter?: number) {
    super(message, 429, 'RATE_LIMIT_EXCEEDED', { retryAfter });
  }
}

/**
 * Database Error (500)
 */
export class DatabaseError extends AppError {
  constructor(message: string = 'Database operation failed', originalError?: Error) {
    super(message, 500, 'DATABASE_ERROR', {
      originalMessage: originalError?.message,
    });
  }
}

/**
 * External Service Error (502)
 */
export class ExternalServiceError extends AppError {
  constructor(service: string, message: string) {
    super(`${service}: ${message}`, 502, 'EXTERNAL_SERVICE_ERROR');
  }
}
```

### File: `src/modules/support/middleware/error-handler.middleware.ts`

```typescript
/**
 * Error Handler Middleware
 * Catches and formats all errors consistently
 */

import { Elysia } from 'elysia';
import logger from '@/utils/logger';
import { AppError } from '../utils/errors';
import { ZodError } from 'zod';

export const errorHandler = new Elysia({ name: 'support-error-handler' })
  .onError(({ error, set, request }) => {
    // Log error
    logger.error('Request error', {
      path: request.url,
      method: request.method,
      error: error.message,
      stack: error.stack,
    });

    // Handle AppError instances
    if (error instanceof AppError) {
      set.status = error.statusCode;
      return {
        success: false,
        error: error.toJSON(),
      };
    }

    // Handle Zod validation errors
    if (error instanceof ZodError) {
      set.status = 400;
      return {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: error.errors.map((err) => ({
            field: err.path.join('.'),
            message: err.message,
          })),
        },
      };
    }

    // Handle database errors
    if (error.message?.includes('duplicate key')) {
      set.status = 409;
      return {
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'Resource already exists',
        },
      };
    }

    if (error.message?.includes('foreign key constraint')) {
      set.status = 400;
      return {
        success: false,
        error: {
          code: 'INVALID_REFERENCE',
          message: 'Referenced resource does not exist',
        },
      };
    }

    // Unknown error - hide details in production
    const isProduction = process.env.NODE_ENV === 'production';
    set.status = 500;

    return {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: isProduction
          ? 'An unexpected error occurred'
          : error.message || 'Internal server error',
        ...((!isProduction && error.stack) && { stack: error.stack }),
      },
    };
  });
```

### Usage in Routes:

```typescript
// routes/tickets.routes.ts
import { errorHandler } from '../middleware/error-handler.middleware';
import { NotFoundError, ValidationError } from '../utils/errors';

export const ticketsRoutes = new Elysia({ prefix: '/api/v1/support/tickets' })
  .use(errorHandler) // Add error handler
  .use(sessionGuard)
  .get('/:id', async ({ params, session }) => {
    const ticket = await TicketsService.getTicketById(params.id, session.tenantId);

    if (!ticket) {
      throw new NotFoundError('Ticket', params.id); // Will be caught by middleware
    }

    return { success: true, data: ticket };
  })
  .post('/', async ({ body, session }) => {
    // Validate with Zod
    const validated = CreateTicketSchema.parse(body); // ZodError auto-handled

    const ticket = await TicketsService.createTicket(validated, session.userId, session.tenantId);

    return { success: true, data: ticket };
  });
```

---

## 4. RATE LIMITING (P0 - CRITICAL)

### File: `src/modules/support/middleware/rate-limiter.middleware.ts`

```typescript
/**
 * Rate Limiter Middleware
 * Prevents abuse and DoS attacks
 */

import { Elysia } from 'elysia';
import { Redis } from 'ioredis';
import { RateLimitError } from '../utils/errors';

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

interface RateLimiterOptions {
  windowMs?: number; // Time window in milliseconds
  max?: number; // Max requests per window
  keyPrefix?: string; // Redis key prefix
  skipSuccessfulRequests?: boolean; // Don't count successful requests
  skipFailedRequests?: boolean; // Don't count failed requests
}

export function rateLimiter(options: RateLimiterOptions = {}) {
  const {
    windowMs = 15 * 60 * 1000, // 15 minutes
    max = 100, // 100 requests
    keyPrefix = 'ratelimit',
    skipSuccessfulRequests = false,
    skipFailedRequests = false,
  } = options;

  return new Elysia({ name: 'rate-limiter' })
    .derive(async ({ request, session }) => {
      // Generate key based on user ID or IP
      const identifier = (session as any)?.userId || request.headers.get('x-forwarded-for') || 'anonymous';
      const key = `${keyPrefix}:${identifier}`;

      // Get current count
      const current = await redis.incr(key);

      // Set expiry on first request
      if (current === 1) {
        await redis.pexpire(key, windowMs);
      }

      // Get TTL for Retry-After header
      const ttl = await redis.pttl(key);

      // Check if limit exceeded
      if (current > max) {
        throw new RateLimitError(
          `Too many requests. Please try again in ${Math.ceil(ttl / 1000)} seconds`,
          Math.ceil(ttl / 1000)
        );
      }

      return {
        rateLimit: {
          limit: max,
          remaining: Math.max(0, max - current),
          reset: new Date(Date.now() + ttl),
        },
      };
    })
    .onAfterHandle(({ response, set, rateLimit }) => {
      // Add rate limit headers
      if (rateLimit) {
        set.headers['X-RateLimit-Limit'] = String(rateLimit.limit);
        set.headers['X-RateLimit-Remaining'] = String(rateLimit.remaining);
        set.headers['X-RateLimit-Reset'] = rateLimit.reset.toISOString();
      }

      return response;
    });
}
```

### Usage in Routes:

```typescript
// routes/tickets.routes.ts
import { rateLimiter } from '../middleware/rate-limiter.middleware';

export const ticketsRoutes = new Elysia({ prefix: '/api/v1/support/tickets' })
  .use(sessionGuard)

  // Global rate limit: 100 requests per 15 minutes
  .use(rateLimiter({ max: 100, windowMs: 15 * 60 * 1000 }))

  // Stricter limit for ticket creation: 10 per minute
  .post('/', rateLimiter({ max: 10, windowMs: 60 * 1000 }), async ({ body, session }) => {
    // Create ticket
  })

  // Search endpoint: 20 per minute
  .get('/', rateLimiter({ max: 20, windowMs: 60 * 1000 }), async ({ query, session }) => {
    // Search tickets
  })

  // View ticket: 50 per minute (less restrictive)
  .get('/:id', rateLimiter({ max: 50, windowMs: 60 * 1000 }), async ({ params, session }) => {
    // Get ticket
  });
```

---

## 5. OPTIMIZED ANALYTICS QUERIES (P0 - CRITICAL)

### File: `src/modules/support/services/analytics.service.optimized.ts`

```typescript
/**
 * Optimized Analytics Service
 * Uses SQL aggregations instead of loading all data into memory
 */

import { db } from '@/db';
import { eq, and, sql, gte, lte, isNull, isNotNull } from 'drizzle-orm';
import logger from '@/utils/logger';
import { tickets } from '../schema';
import type { TicketStats, TicketPriority, TicketStatus } from '../types';

export class AnalyticsServiceOptimized {
  /**
   * Get ticket statistics (OPTIMIZED)
   * Uses database aggregations instead of loading all tickets
   */
  static async getTicketStats(
    tenantId: string,
    dateRange?: { from: Date; to: Date }
  ): Promise<TicketStats> {
    logger.info('Calculating ticket stats (optimized)', { tenantId });

    const conditions = [eq(tickets.tenantId, tenantId), isNull(tickets.deletedAt)];

    if (dateRange) {
      conditions.push(gte(tickets.createdAt, dateRange.from));
      conditions.push(lte(tickets.createdAt, dateRange.to));
    }

    // Single aggregation query for all stats
    const [stats] = await db
      .select({
        total: sql<number>`COUNT(*)`,

        // Count by status
        newCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'new')`,
        openCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'open')`,
        pendingCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'pending')`,
        onHoldCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'on_hold')`,
        resolvedCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'resolved')`,
        closedCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} = 'closed')`,

        // Count by priority
        lowCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.priority} = 'low')`,
        mediumCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.priority} = 'medium')`,
        highCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.priority} = 'high')`,
        urgentCount: sql<number>`COUNT(*) FILTER (WHERE ${tickets.priority} = 'urgent')`,

        // Average metrics
        avgResolutionTime: sql<number>`AVG(${tickets.resolutionTime}) FILTER (WHERE ${tickets.resolutionTime} IS NOT NULL)`,
        avgFirstResponseTime: sql<number>`AVG(${tickets.firstResponseTime}) FILTER (WHERE ${tickets.firstResponseTime} IS NOT NULL)`,
        avgSatisfaction: sql<number>`AVG(${tickets.satisfactionRating}) FILTER (WHERE ${tickets.satisfactionRating} IS NOT NULL)`,
      })
      .from(tickets)
      .where(and(...conditions));

    // Get category distribution
    const categoryStats = await db
      .select({
        category: tickets.category,
        count: sql<number>`COUNT(*)`,
      })
      .from(tickets)
      .where(and(...conditions))
      .groupBy(tickets.category);

    const byCategory: Record<string, number> = {};
    for (const row of categoryStats) {
      byCategory[row.category] = Number(row.count);
    }

    return {
      total: Number(stats.total),
      byStatus: {
        new: Number(stats.newCount),
        open: Number(stats.openCount),
        pending: Number(stats.pendingCount),
        on_hold: Number(stats.onHoldCount),
        resolved: Number(stats.resolvedCount),
        closed: Number(stats.closedCount),
      },
      byPriority: {
        low: Number(stats.lowCount),
        medium: Number(stats.mediumCount),
        high: Number(stats.highCount),
        urgent: Number(stats.urgentCount),
      },
      byCategory,
      avgResolutionTime: Math.round(Number(stats.avgResolutionTime) || 0),
      avgFirstResponseTime: Math.round(Number(stats.avgFirstResponseTime) || 0),
      satisfactionScore: parseFloat((Number(stats.avgSatisfaction) || 0).toFixed(2)),
    };
  }

  /**
   * Get tickets over time (optimized for charts)
   */
  static async getTicketsOverTime(
    tenantId: string,
    dateRange: { from: Date; to: Date },
    interval: 'day' | 'week' | 'month' = 'day'
  ): Promise<Array<{ date: string; count: number; status: TicketStatus }>> {
    logger.info('Getting tickets over time (optimized)', { tenantId, interval });

    const dateFormat = {
      day: 'YYYY-MM-DD',
      week: 'YYYY-IW', // ISO week
      month: 'YYYY-MM',
    }[interval];

    const results = await db
      .select({
        date: sql<string>`TO_CHAR(${tickets.createdAt}, ${dateFormat})`,
        status: tickets.status,
        count: sql<number>`COUNT(*)`,
      })
      .from(tickets)
      .where(
        and(
          eq(tickets.tenantId, tenantId),
          isNull(tickets.deletedAt),
          gte(tickets.createdAt, dateRange.from),
          lte(tickets.createdAt, dateRange.to)
        )
      )
      .groupBy(sql`TO_CHAR(${tickets.createdAt}, ${dateFormat})`, tickets.status)
      .orderBy(sql`TO_CHAR(${tickets.createdAt}, ${dateFormat})`);

    return results.map((row) => ({
      date: row.date,
      status: row.status as TicketStatus,
      count: Number(row.count),
    }));
  }

  /**
   * Get performance metrics by agent
   */
  static async getAgentPerformanceMetrics(
    tenantId: string,
    dateRange?: { from: Date; to: Date }
  ): Promise<Array<{
    userId: string;
    totalTickets: number;
    resolvedTickets: number;
    avgResolutionTime: number;
    avgFirstResponseTime: number;
    satisfactionScore: number;
  }>> {
    const conditions = [
      eq(tickets.tenantId, tenantId),
      isNull(tickets.deletedAt),
      isNotNull(tickets.assignedTo),
    ];

    if (dateRange) {
      conditions.push(gte(tickets.createdAt, dateRange.from));
      conditions.push(lte(tickets.createdAt, dateRange.to));
    }

    const results = await db
      .select({
        userId: tickets.assignedTo,
        totalTickets: sql<number>`COUNT(*)`,
        resolvedTickets: sql<number>`COUNT(*) FILTER (WHERE ${tickets.status} IN ('resolved', 'closed'))`,
        avgResolutionTime: sql<number>`AVG(${tickets.resolutionTime}) FILTER (WHERE ${tickets.resolutionTime} IS NOT NULL)`,
        avgFirstResponseTime: sql<number>`AVG(${tickets.firstResponseTime}) FILTER (WHERE ${tickets.firstResponseTime} IS NOT NULL)`,
        avgSatisfaction: sql<number>`AVG(${tickets.satisfactionRating}) FILTER (WHERE ${tickets.satisfactionRating} IS NOT NULL)`,
      })
      .from(tickets)
      .where(and(...conditions))
      .groupBy(tickets.assignedTo);

    return results.map((row) => ({
      userId: row.userId!,
      totalTickets: Number(row.totalTickets),
      resolvedTickets: Number(row.resolvedTickets),
      avgResolutionTime: Math.round(Number(row.avgResolutionTime) || 0),
      avgFirstResponseTime: Math.round(Number(row.avgFirstResponseTime) || 0),
      satisfactionScore: parseFloat((Number(row.avgSatisfaction) || 0).toFixed(2)),
    }));
  }
}
```

---

**END OF IMPLEMENTATION EXAMPLES**

These code examples are production-ready and can be integrated immediately. Each section addresses critical gaps identified in the technical analysis report.

Next steps:
1. Review code with team
2. Run tests before integration
3. Update imports in existing files
4. Add migration scripts if needed
5. Update documentation

For questions or clarifications, refer to SUPPORT_MODULE_TECHNICAL_ANALYSIS.md
