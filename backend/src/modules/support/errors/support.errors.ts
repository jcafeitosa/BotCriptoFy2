/**
 * Support Module Custom Errors
 * Centralized error definitions with proper HTTP status codes
 */

/**
 * Base Support Error
 */
export class SupportError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'SUPPORT_ERROR',
    public readonly details?: Record<string, any>
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      error: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      details: this.details,
    };
  }
}

/**
 * Ticket Not Found Error (404)
 */
export class TicketNotFoundError extends SupportError {
  constructor(ticketId: string) {
    super(
      `Ticket not found: ${ticketId}`,
      404,
      'TICKET_NOT_FOUND',
      { ticketId }
    );
  }
}

/**
 * SLA Policy Not Found Error (404)
 */
export class SLAPolicyNotFoundError extends SupportError {
  constructor(policyId: string) {
    super(
      `SLA policy not found: ${policyId}`,
      404,
      'SLA_POLICY_NOT_FOUND',
      { policyId }
    );
  }
}

/**
 * Article Not Found Error (404)
 */
export class ArticleNotFoundError extends SupportError {
  constructor(articleId: string) {
    super(
      `Knowledge base article not found: ${articleId}`,
      404,
      'ARTICLE_NOT_FOUND',
      { articleId }
    );
  }
}

/**
 * Automation Not Found Error (404)
 */
export class AutomationNotFoundError extends SupportError {
  constructor(automationId: string) {
    super(
      `Automation not found: ${automationId}`,
      404,
      'AUTOMATION_NOT_FOUND',
      { automationId }
    );
  }
}

/**
 * Canned Response Not Found Error (404)
 */
export class CannedResponseNotFoundError extends SupportError {
  constructor(responseId: string) {
    super(
      `Canned response not found: ${responseId}`,
      404,
      'CANNED_RESPONSE_NOT_FOUND',
      { responseId }
    );
  }
}

/**
 * Validation Error (400)
 */
export class ValidationError extends SupportError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Unauthorized Error (401)
 */
export class UnauthorizedError extends SupportError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

/**
 * Forbidden Error (403)
 */
export class ForbiddenError extends SupportError {
  constructor(message: string = 'Forbidden', details?: Record<string, any>) {
    super(message, 403, 'FORBIDDEN', details);
  }
}

/**
 * Permission Denied Error (403)
 */
export class PermissionDeniedError extends SupportError {
  constructor(message: string = 'Permission denied', details?: Record<string, any>) {
    super(message, 403, 'PERMISSION_DENIED', details);
  }
}

/**
 * Tenant Inactive Error (403)
 */
export class TenantInactiveError extends SupportError {
  constructor(tenantId: string, status: string) {
    super(
      `Tenant is not active: ${status}`,
      403,
      'TENANT_INACTIVE',
      { tenantId, status }
    );
  }
}

/**
 * SLA Policy In Use Error (409)
 */
export class SLAPolicyInUseError extends SupportError {
  constructor(policyId: string, ticketCount: number) {
    super(
      `Cannot delete SLA policy: ${ticketCount} tickets are using it`,
      409,
      'SLA_POLICY_IN_USE',
      { policyId, ticketCount }
    );
  }
}

/**
 * Duplicate SLA Policy Error (409)
 */
export class DuplicateSLAPolicyError extends SupportError {
  constructor(priority: string) {
    super(
      `SLA policy for priority '${priority}' already exists`,
      409,
      'DUPLICATE_SLA_POLICY',
      { priority }
    );
  }
}

/**
 * SLA Policy Conflict Error (409) - Alias for DuplicateSLAPolicyError
 */
export class SLAPolicyConflictError extends DuplicateSLAPolicyError {
  constructor(priority: string, tenantId?: string) {
    super(priority);
    if (tenantId) {
      Object.assign(this.details, { tenantId });
    }
  }
}

/**
 * Invalid SLA Times Error (400)
 */
export class InvalidSLATimesError extends SupportError {
  constructor(firstResponse: number, resolution: number) {
    super(
      'Resolution time must be greater than or equal to first response time',
      400,
      'INVALID_SLA_TIMES',
      { firstResponse, resolution }
    );
  }
}

/**
 * File Too Large Error (413)
 */
export class FileTooLargeError extends SupportError {
  constructor(size: number, maxSize: number) {
    super(
      `File size (${size} bytes) exceeds maximum allowed (${maxSize} bytes)`,
      413,
      'FILE_TOO_LARGE',
      { size, maxSize }
    );
  }
}

/**
 * Invalid File Type Error (400)
 */
export class InvalidFileTypeError extends SupportError {
  constructor(contentType: string, allowedTypes: string[]) {
    super(
      `File type '${contentType}' is not allowed`,
      400,
      'INVALID_FILE_TYPE',
      { contentType, allowedTypes }
    );
  }
}

/**
 * Rate Limit Exceeded Error (429)
 */
export class RateLimitExceededError extends SupportError {
  constructor(limit: number, window: number, retryAfter: Date) {
    super(
      `Rate limit exceeded: ${limit} requests per ${window} seconds`,
      429,
      'RATE_LIMIT_EXCEEDED',
      { limit, window, retryAfter: retryAfter.toISOString() }
    );
  }
}

/**
 * Notification Error (500)
 */
export class NotificationError extends SupportError {
  constructor(message: string, originalError?: Error) {
    super(
      `Notification failed: ${message}`,
      500,
      'NOTIFICATION_ERROR',
      { originalError: originalError?.message }
    );
  }
}

/**
 * Database Error (500)
 */
export class DatabaseError extends SupportError {
  constructor(message: string, operation: string, originalError?: Error) {
    super(
      `Database error during ${operation}: ${message}`,
      500,
      'DATABASE_ERROR',
      { operation, originalError: originalError?.message }
    );
  }
}

/**
 * Cache Error (500)
 */
export class CacheError extends SupportError {
  constructor(message: string, operation: string, originalError?: Error) {
    super(
      `Cache error during ${operation}: ${message}`,
      500,
      'CACHE_ERROR',
      { operation, originalError: originalError?.message }
    );
  }
}

/**
 * Automation Execution Error (500)
 */
export class AutomationExecutionError extends SupportError {
  constructor(automationId: string, ticketId: string, originalError?: Error) {
    super(
      `Automation execution failed`,
      500,
      'AUTOMATION_EXECUTION_ERROR',
      { automationId, ticketId, originalError: originalError?.message }
    );
  }
}

/**
 * Invalid Pagination Error (400)
 */
export class InvalidPaginationError extends SupportError {
  constructor(message: string, details?: Record<string, any>) {
    super(message, 400, 'INVALID_PAGINATION', details);
  }
}

/**
 * SQL Injection Attempt Error (400)
 */
export class SQLInjectionAttemptError extends SupportError {
  constructor(query: string) {
    super(
      'Potentially malicious input detected',
      400,
      'SQL_INJECTION_ATTEMPT',
      { sanitizedQuery: query.slice(0, 100) }
    );
  }
}

/**
 * Error Handler Utility
 */
export function handleSupportError(error: unknown): { statusCode: number; body: any } {
  if (error instanceof SupportError) {
    return {
      statusCode: error.statusCode,
      body: {
        success: false,
        ...error.toJSON(),
      },
    };
  }

  // Zod validation errors
  if (error && typeof error === 'object' && 'issues' in error) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'ValidationError',
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: error,
      },
    };
  }

  // Generic error
  const message = error instanceof Error ? error.message : String(error);
  return {
    statusCode: 500,
    body: {
      success: false,
      error: 'InternalServerError',
      message,
      code: 'INTERNAL_ERROR',
    },
  };
}
