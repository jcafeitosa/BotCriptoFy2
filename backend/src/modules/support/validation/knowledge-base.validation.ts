/**
 * Knowledge Base Validation Schemas
 * Zod schemas for KB article operations
 */

import { z } from 'elysia';

/**
 * Create Article Schema
 */
export const createArticleSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must not exceed 200 characters')
    .trim(),
  content: z
    .string()
    .min(50, 'Content must be at least 50 characters')
    .max(50000, 'Content must not exceed 50,000 characters')
    .trim(),
  category: z
    .string()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category must not exceed 100 characters')
    .trim(),
  tags: z
    .array(z.string().min(1).max(50))
    .max(15, 'Maximum 15 tags allowed')
    .optional()
    .default([]),
});

/**
 * Update Article Schema
 */
export const updateArticleSchema = z.object({
  title: z
    .string()
    .min(5, 'Title must be at least 5 characters')
    .max(200, 'Title must not exceed 200 characters')
    .trim()
    .optional(),
  content: z
    .string()
    .min(50, 'Content must be at least 50 characters')
    .max(50000, 'Content must not exceed 50,000 characters')
    .trim()
    .optional(),
  category: z
    .string()
    .min(2, 'Category must be at least 2 characters')
    .max(100, 'Category must not exceed 100 characters')
    .trim()
    .optional(),
  tags: z
    .array(z.string().min(1).max(50))
    .max(15, 'Maximum 15 tags allowed')
    .optional(),
});

/**
 * List Articles Query Schema
 */
export const listArticlesQuerySchema = z.object({
  category: z.string().max(100).optional(),
  tags: z.array(z.string().max(50)).max(10).optional(),
  isPublished: z.coerce.boolean().optional(),
  search: z.string().max(500, 'Search query too long').optional(),
  page: z.coerce.number().int().positive().max(10000, 'Page number too high').default(1),
  limit: z.coerce.number().int().positive().max(100, 'Limit must not exceed 100').default(20),
});

/**
 * Search Articles Query Schema
 */
export const searchArticlesQuerySchema = z.object({
  query: z
    .string()
    .min(2, 'Search query must be at least 2 characters')
    .max(500, 'Search query too long')
    .trim(),
  publishedOnly: z.coerce.boolean().default(true),
});

/**
 * Mark Helpful Schema
 */
export const markHelpfulSchema = z.object({
  isHelpful: z.boolean(),
});

/**
 * Type Exports
 */
export type CreateArticleInput = z.infer<typeof createArticleSchema>;
export type UpdateArticleInput = z.infer<typeof updateArticleSchema>;
export type ListArticlesQuery = z.infer<typeof listArticlesQuerySchema>;
export type SearchArticlesQuery = z.infer<typeof searchArticlesQuerySchema>;
export type MarkHelpfulInput = z.infer<typeof markHelpfulSchema>;
