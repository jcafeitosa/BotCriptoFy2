/**
 * Ticket Validation Schemas
 * Zod schemas for ticket operations (Regra #19 - AGENTS.md)
 */

import { z } from 'elysia';

/**
 * Ticket Priority Enum
 */
export const ticketPrioritySchema = z.enum(['low', 'medium', 'high', 'urgent'], {
  errorMap: () => ({ message: 'Priority must be one of: low, medium, high, urgent' }),
});

/**
 * Ticket Status Enum
 */
export const ticketStatusSchema = z.enum(['new', 'open', 'pending', 'on_hold', 'resolved', 'closed'], {
  errorMap: () => ({ message: 'Status must be one of: new, open, pending, on_hold, resolved, closed' }),
});

/**
 * Ticket Source Enum
 */
export const ticketSourceSchema = z.enum(['email', 'phone', 'chat', 'web', 'api'], {
  errorMap: () => ({ message: 'Source must be one of: email, phone, chat, web, api' }),
});

/**
 * UUID Validation
 */
export const uuidSchema = z.string().uuid({ message: 'Invalid UUID format' });

/**
 * Ticket Number Validation
 */
export const ticketNumberSchema = z.string().regex(/^[A-Z]+-\d+$/, {
  message: 'Invalid ticket number format (expected: PREFIX-NUMBER)',
});

/**
 * Create Ticket Schema
 */
export const createTicketSchema = z.object({
  contactId: uuidSchema.optional(),
  subject: z
    .string()
    .min(3, 'Subject must be at least 3 characters')
    .max(255, 'Subject must not exceed 255 characters')
    .trim(),
  description: z
    .string()
    .min(10, 'Description must be at least 10 characters')
    .max(10000, 'Description must not exceed 10,000 characters')
    .trim(),
  priority: ticketPrioritySchema,
  category: z
    .string()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category must not exceed 100 characters')
    .trim(),
  source: ticketSourceSchema,
  assignedTo: z.string().min(1).optional(),
  tags: z.array(z.string().min(1).max(50)).max(20, 'Maximum 20 tags allowed').optional(),
  customFields: z.record(z.string(), z.any()).optional(),
});

/**
 * Update Ticket Schema
 */
export const updateTicketSchema = z.object({
  subject: z
    .string()
    .min(3, 'Subject must be at least 3 characters')
    .max(255, 'Subject must not exceed 255 characters')
    .trim()
    .optional(),
  description: z
    .string()
    .min(10, 'Description must be at least 10 characters')
    .max(10000, 'Description must not exceed 10,000 characters')
    .trim()
    .optional(),
  priority: ticketPrioritySchema.optional(),
  category: z
    .string()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category must not exceed 100 characters')
    .trim()
    .optional(),
  assignedTo: z.string().min(1).optional(),
  tags: z.array(z.string().min(1).max(50)).max(20, 'Maximum 20 tags allowed').optional(),
  customFields: z.record(z.string(), z.any()).optional(),
});

/**
 * List Tickets Query Schema
 */
export const listTicketsQuerySchema = z.object({
  status: z.union([ticketStatusSchema, z.array(ticketStatusSchema)]).optional(),
  priority: z.union([ticketPrioritySchema, z.array(ticketPrioritySchema)]).optional(),
  category: z.union([z.string(), z.array(z.string())]).optional(),
  assignedTo: z.string().optional(),
  contactId: uuidSchema.optional(),
  source: ticketSourceSchema.optional(),
  search: z.string().max(500, 'Search query too long').optional(),
  page: z.coerce.number().int().positive().max(10000, 'Page number too high').default(1),
  limit: z.coerce.number().int().positive().max(100, 'Limit must not exceed 100').default(20),
  sortBy: z.enum(['createdAt', 'updatedAt', 'priority', 'dueDate']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  dateFrom: z.coerce.date().optional(),
  dateTo: z.coerce.date().optional(),
});

/**
 * Assign Ticket Schema
 */
export const assignTicketSchema = z.object({
  assignedTo: z.string().min(1, 'Assigned user ID is required'),
});

/**
 * Change Status Schema
 */
export const changeStatusSchema = z.object({
  status: ticketStatusSchema,
});

/**
 * Resolve Ticket Schema
 */
export const resolveTicketSchema = z.object({
  resolutionNote: z
    .string()
    .min(10, 'Resolution note must be at least 10 characters')
    .max(5000, 'Resolution note must not exceed 5,000 characters')
    .trim(),
});

/**
 * Add Message Schema
 */
export const addMessageSchema = z.object({
  message: z
    .string()
    .min(1, 'Message cannot be empty')
    .max(10000, 'Message must not exceed 10,000 characters')
    .trim(),
  isInternal: z.boolean().default(false),
  isFromCustomer: z.boolean().default(false),
  attachments: z
    .array(
      z.object({
        filename: z.string().min(1).max(255),
        contentType: z
          .string()
          .regex(/^[a-z]+\/[a-z0-9\-\+\.]+$/, 'Invalid content type'),
        size: z.number().int().positive().max(10 * 1024 * 1024, 'File size must not exceed 10MB'),
        url: z.string().url('Invalid URL'),
      })
    )
    .max(5, 'Maximum 5 attachments allowed')
    .optional(),
});

/**
 * Rate Satisfaction Schema
 */
export const rateSatisfactionSchema = z.object({
  rating: z.number().int().min(1, 'Rating must be at least 1').max(5, 'Rating must not exceed 5'),
  comment: z
    .string()
    .max(1000, 'Comment must not exceed 1,000 characters')
    .trim()
    .optional(),
});

/**
 * File Upload Validation
 */
export const fileUploadSchema = z.object({
  filename: z
    .string()
    .min(1, 'Filename is required')
    .max(255, 'Filename too long')
    .regex(/^[a-zA-Z0-9\-\_\. ]+$/, 'Filename contains invalid characters'),
  contentType: z
    .string()
    .regex(/^[a-z]+\/[a-z0-9\-\+\.]+$/, 'Invalid content type')
    .refine(
      (ct) => {
        const allowedTypes = [
          'image/jpeg',
          'image/png',
          'image/gif',
          'image/webp',
          'application/pdf',
          'text/plain',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ];
        return allowedTypes.includes(ct);
      },
      { message: 'File type not allowed' }
    ),
  size: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024, 'File size must not exceed 10MB'),
  buffer: z.instanceof(Buffer),
});

/**
 * Sanitize Search Query (Prevent SQL Injection)
 */
export function sanitizeSearchQuery(query: string): string {
  return query
    .replace(/[^\w\s\-\@\.]/g, '') // Remove special chars except word chars, spaces, -, @, .
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim()
    .slice(0, 500); // Max length
}

/**
 * Validate Pagination Limits
 */
export function validatePaginationLimits(page: number, limit: number): void {
  const MAX_PAGE = 10000;
  const MAX_LIMIT = 100;
  const MAX_OFFSET = 100000;

  if (page > MAX_PAGE) {
    throw new Error(`Page number must not exceed ${MAX_PAGE}`);
  }

  if (limit > MAX_LIMIT) {
    throw new Error(`Limit must not exceed ${MAX_LIMIT}`);
  }

  const offset = (page - 1) * limit;
  if (offset > MAX_OFFSET) {
    throw new Error(`Requested offset (${offset}) exceeds maximum allowed (${MAX_OFFSET})`);
  }
}

/**
 * Type Exports
 */
export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;
export type AssignTicketInput = z.infer<typeof assignTicketSchema>;
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;
export type ResolveTicketInput = z.infer<typeof resolveTicketSchema>;
export type AddMessageInput = z.infer<typeof addMessageSchema>;
export type RateSatisfactionInput = z.infer<typeof rateSatisfactionSchema>;
export type FileUpload = z.infer<typeof fileUploadSchema>;
