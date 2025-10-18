/**
 * SLA Validation Schemas
 * Zod schemas for SLA policy operations
 */

import { z } from 'elysia';
import { ticketPrioritySchema } from './tickets.validation';

/**
 * Create SLA Policy Schema
 */
export const createSLAPolicySchema = z.object({
  name: z
    .string()
    .min(3, 'Name must be at least 3 characters')
    .max(100, 'Name must not exceed 100 characters')
    .trim(),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .trim()
    .optional(),
  priority: ticketPrioritySchema,
  firstResponseMinutes: z
    .number()
    .int()
    .positive('First response time must be positive')
    .max(43200, 'First response time must not exceed 30 days (43200 minutes)'),
  resolutionMinutes: z
    .number()
    .int()
    .positive('Resolution time must be positive')
    .max(43200, 'Resolution time must not exceed 30 days (43200 minutes)'),
  businessHoursOnly: z.boolean().default(false),
});

/**
 * Update SLA Policy Schema
 */
export const updateSLAPolicySchema = z.object({
  name: z
    .string()
    .min(3, 'Name must be at least 3 characters')
    .max(100, 'Name must not exceed 100 characters')
    .trim()
    .optional(),
  description: z
    .string()
    .max(500, 'Description must not exceed 500 characters')
    .trim()
    .optional(),
  firstResponseMinutes: z
    .number()
    .int()
    .positive('First response time must be positive')
    .max(43200, 'First response time must not exceed 30 days (43200 minutes)')
    .optional(),
  resolutionMinutes: z
    .number()
    .int()
    .positive('Resolution time must be positive')
    .max(43200, 'Resolution time must not exceed 30 days (43200 minutes)')
    .optional(),
  businessHoursOnly: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

/**
 * SLA Metrics Query Schema
 */
export const slaMetricsQuerySchema = z.object({
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

/**
 * Validation: Ensure resolution time >= first response time
 */
export function validateSLATimes(firstResponse: number, resolution: number): void {
  if (resolution < firstResponse) {
    throw new Error('Resolution time must be greater than or equal to first response time');
  }
}

/**
 * Type Exports
 */
export type CreateSLAPolicyInput = z.infer<typeof createSLAPolicySchema>;
export type UpdateSLAPolicyInput = z.infer<typeof updateSLAPolicySchema>;
export type SLAMetricsQuery = z.infer<typeof slaMetricsQuerySchema>;
