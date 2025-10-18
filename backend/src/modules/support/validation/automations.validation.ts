/**
 * Automations Validation Schemas
 * Zod schemas for ticket automation operations
 */

import { z } from 'elysia';
import { ticketPrioritySchema, ticketStatusSchema } from './tickets.validation';

/**
 * Automation Trigger Enum
 */
export const automationTriggerSchema = z.enum(['on_create', 'on_update', 'on_status_change', 'on_assign'], {
  errorMap: () => ({ message: 'Invalid trigger type' }),
});

/**
 * Automation Conditions Schema
 */
export const automationConditionsSchema = z.record(
  z.string(),
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.union([z.string(), z.number()])),
  ])
).refine(
  (conditions) => Object.keys(conditions).length > 0,
  { message: 'At least one condition is required' }
);

/**
 * Automation Actions Schema
 */
export const automationActionsSchema = z.object({
  assignTo: z.string().min(1).optional(),
  changeStatus: ticketStatusSchema.optional(),
  changePriority: ticketPrioritySchema.optional(),
  addTag: z.union([
    z.string().min(1).max(50),
    z.array(z.string().min(1).max(50)).max(10)
  ]).optional(),
  removeTag: z.union([
    z.string().min(1).max(50),
    z.array(z.string().min(1).max(50)).max(10)
  ]).optional(),
  sendNotification: z.object({
    message: z.string().min(1).max(1000),
    priority: z.enum(['low', 'normal', 'high', 'urgent']).default('normal'),
  }).optional(),
  addNote: z.string().min(1).max(1000).optional(),
}).refine(
  (actions) => Object.keys(actions).length > 0,
  { message: 'At least one action is required' }
);

/**
 * Create Automation Schema
 */
export const createAutomationSchema = z.object({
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
  trigger: automationTriggerSchema,
  conditions: automationConditionsSchema,
  actions: automationActionsSchema,
});

/**
 * Update Automation Schema
 */
export const updateAutomationSchema = z.object({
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
  conditions: automationConditionsSchema.optional(),
  actions: automationActionsSchema.optional(),
  isActive: z.boolean().optional(),
});

/**
 * Test Automation Schema
 */
export const testAutomationSchema = z.object({
  sampleTicket: z.object({
    priority: ticketPrioritySchema,
    status: ticketStatusSchema,
    category: z.string().min(1),
    source: z.enum(['email', 'phone', 'chat', 'web', 'api']),
    tags: z.array(z.string()).optional(),
  }),
});

/**
 * Type Exports
 */
export type AutomationTrigger = z.infer<typeof automationTriggerSchema>;
export type AutomationConditions = z.infer<typeof automationConditionsSchema>;
export type AutomationActions = z.infer<typeof automationActionsSchema>;
export type CreateAutomationInput = z.infer<typeof createAutomationSchema>;
export type UpdateAutomationInput = z.infer<typeof updateAutomationSchema>;
export type TestAutomationInput = z.infer<typeof testAutomationSchema>;
