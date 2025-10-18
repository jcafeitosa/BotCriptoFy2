/**
 * SQL Helper Functions
 * Safe SQL query builders to prevent SQL injection
 */

import { sql, SQL } from 'drizzle-orm';
import { PgColumn } from 'drizzle-orm/pg-core';

/**
 * Safely build LIKE query for text search
 * Prevents SQL injection by parameterizing the search term
 */
export function safeLikeQuery(column: PgColumn, searchTerm: string): SQL {
  // Escape special characters for LIKE
  const escapedTerm = searchTerm
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');

  // Use parameterized query
  return sql`${column} ILIKE ${`%${escapedTerm}%`}`;
}

/**
 * Safely build full-text search query
 * Uses PostgreSQL's to_tsquery for safe full-text search
 */
export function safeFullTextSearch(column: PgColumn, searchTerm: string): SQL {
  // Sanitize search term for tsquery
  const sanitized = searchTerm
    .replace(/[^\w\s]/g, '') // Remove special chars
    .trim()
    .split(/\s+/)
    .filter(term => term.length > 0)
    .join(' & '); // Use AND operator

  if (!sanitized) {
    // Return always-false condition for empty search
    return sql`FALSE`;
  }

  return sql`to_tsvector('english', ${column}) @@ to_tsquery('english', ${sanitized})`;
}

/**
 * Safely build array contains query
 */
export function safeArrayContains(column: PgColumn, values: string[]): SQL {
  if (!values || values.length === 0) {
    return sql`TRUE`; // No filter
  }

  // Parameterize each value
  return sql`${column} && ARRAY[${sql.join(values.map(v => sql`${v}`), sql`, `)}]::text[]`;
}

/**
 * Safely build date range query
 */
export function safeDateRange(column: PgColumn, from?: Date, to?: Date): SQL | undefined {
  if (!from && !to) {
    return undefined;
  }

  if (from && to) {
    return sql`${column} BETWEEN ${from} AND ${to}`;
  }

  if (from) {
    return sql`${column} >= ${from}`;
  }

  return sql`${column} <= ${to}`;
}

/**
 * Safely build IN query
 */
export function safeInQuery<T extends string | number>(column: PgColumn, values: T[]): SQL {
  if (!values || values.length === 0) {
    return sql`FALSE`; // No matches
  }

  return sql`${column} IN (${sql.join(values.map(v => sql`${v}`), sql`, `)})`;
}

/**
 * Sanitize search input
 * Removes potentially dangerous characters
 */
export function sanitizeSearchInput(input: string, maxLength: number = 500): string {
  return input
    .replace(/[<>'"`;\\]/g, '') // Remove dangerous chars
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim()
    .slice(0, maxLength);
}

/**
 * Validate and sanitize sort column
 * Prevents SQL injection via ORDER BY
 */
export function validateSortColumn(column: string, allowedColumns: readonly string[]): string {
  if (!allowedColumns.includes(column)) {
    throw new Error(`Invalid sort column: ${column}`);
  }
  return column;
}

/**
 * Validate and sanitize sort order
 */
export function validateSortOrder(order: string): 'asc' | 'desc' {
  const normalized = order.toLowerCase();
  if (normalized !== 'asc' && normalized !== 'desc') {
    throw new Error(`Invalid sort order: ${order}`);
  }
  return normalized as 'asc' | 'desc';
}

/**
 * Build safe pagination offset
 * Validates bounds and prevents excessive offsets
 */
export function safePaginationOffset(
  page: number,
  limit: number,
  maxOffset: number = 100000
): number {
  const offset = (page - 1) * limit;

  if (offset < 0) {
    throw new Error('Invalid page number');
  }

  if (offset > maxOffset) {
    throw new Error(`Offset ${offset} exceeds maximum allowed (${maxOffset})`);
  }

  return offset;
}

/**
 * Safe aggregation helpers
 */
export const safeAggregations = {
  count: (column: PgColumn) => sql<number>`COUNT(${column})`,
  countDistinct: (column: PgColumn) => sql<number>`COUNT(DISTINCT ${column})`,
  sum: (column: PgColumn) => sql<number>`SUM(${column})`,
  avg: (column: PgColumn) => sql<number>`AVG(${column})`,
  min: (column: PgColumn) => sql<number>`MIN(${column})`,
  max: (column: PgColumn) => sql<number>`MAX(${column})`,
};

/**
 * Safe JSON operations
 */
export const safeJsonOps = {
  /**
   * Safely query JSONB field
   */
  contains: (column: PgColumn, value: any) => sql`${column} @> ${JSON.stringify(value)}::jsonb`,

  /**
   * Safely extract JSONB field
   */
  extract: (column: PgColumn, path: string) => sql`${column}->>${path}`,

  /**
   * Safely check if JSONB has key
   */
  hasKey: (column: PgColumn, key: string) => sql`${column} ? ${key}`,
};

/**
 * Validate pagination limits
 * Prevents excessive pagination and ensures valid values
 */
export function validatePaginationLimits(page: number, limit: number): void {
  if (page < 1) {
    throw new Error('Page must be greater than 0');
  }
  if (limit < 1) {
    throw new Error('Limit must be greater than 0');
  }
  if (limit > 100) {
    throw new Error('Limit cannot exceed 100');
  }
}
