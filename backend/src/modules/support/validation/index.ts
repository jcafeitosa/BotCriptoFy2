/**
 * Validation Schemas Index
 * Central export for all Support module validation schemas
 */

// Tickets
export * from './tickets.validation';

// SLA
export * from './sla.validation';

// Knowledge Base
export * from './knowledge-base.validation';

// Automations
export * from './automations.validation';

// Canned Responses (inline due to simplicity)
import { z } from 'elysia';

export const createCannedResponseSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters')
    .max(100, 'Title must not exceed 100 characters')
    .trim(),
  content: z
    .string()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content must not exceed 5,000 characters')
    .trim(),
  category: z
    .string()
    .max(100, 'Category must not exceed 100 characters')
    .trim()
    .optional(),
  isShared: z.boolean().default(false),
});

export const updateCannedResponseSchema = z.object({
  title: z
    .string()
    .min(3, 'Title must be at least 3 characters')
    .max(100, 'Title must not exceed 100 characters')
    .trim()
    .optional(),
  content: z
    .string()
    .min(10, 'Content must be at least 10 characters')
    .max(5000, 'Content must not exceed 5,000 characters')
    .trim()
    .optional(),
  category: z
    .string()
    .max(100, 'Category must not exceed 100 characters')
    .trim()
    .optional(),
  isShared: z.boolean().optional(),
});

export type CreateCannedResponseInput = z.infer<typeof createCannedResponseSchema>;
export type UpdateCannedResponseInput = z.infer<typeof updateCannedResponseSchema>;
