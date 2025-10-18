/**
 * Error Handler Middleware
 * Centralized error handling for Support module
 */

import { Elysia } from 'elysia';
import { handleSupportError, SupportError } from '../errors/support.errors';
import logger from '@/utils/logger';

/**
 * Error Handler Plugin
 */
export const errorHandler = new Elysia()
  .onError(({ error, set, request }) => {
    // Log error
    logger.error('Support module error', {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      url: request.url,
      method: request.method,
      timestamp: new Date().toISOString(),
    });

    // Handle error
    const { statusCode, body } = handleSupportError(error);
    set.status = statusCode;

    return body;
  });

/**
 * Request Logger Plugin
 */
export const requestLogger = new Elysia()
  .onRequest(({ request }) => {
    logger.debug('Support request', {
      method: request.method,
      url: request.url,
      timestamp: new Date().toISOString(),
    });
  })
  .onAfterHandle(({ request, set }) => {
    logger.debug('Support response', {
      method: request.method,
      url: request.url,
      status: set.status,
      timestamp: new Date().toISOString(),
    });
  });

/**
 * Validation Error Handler
 */
export function handleValidationError(error: any, set: any): any {
  if (error && typeof error === 'object' && 'issues' in error) {
    set.status = 400;
    return {
      success: false,
      error: 'ValidationError',
      message: 'Validation failed',
      details: error.issues.map((issue: any) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }

  throw error;
}

/**
 * Try-Catch Wrapper for Service Methods
 */
export async function tryCatchWrapper<T>(
  operation: () => Promise<T>,
  errorMessage: string,
  context?: Record<string, any>
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    logger.error(errorMessage, {
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      context,
    });

    if (error instanceof SupportError) {
      throw error;
    }

    throw new SupportError(
      errorMessage,
      500,
      'OPERATION_FAILED',
      {
        originalError: error instanceof Error ? error.message : String(error),
        ...context,
      }
    );
  }
}
