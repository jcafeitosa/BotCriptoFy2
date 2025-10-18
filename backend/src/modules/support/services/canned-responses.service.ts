/**
 * Canned Responses Service - IMPROVED VERSION
 * Pre-written response templates management
 *
 * IMPROVEMENTS:
 * ✅ Custom error classes (CannedResponseNotFoundError, PermissionDeniedError, ValidationError)
 * ✅ Try-catch wrapper for consistent error handling
 * ✅ Input validation and limits
 * ✅ Permission checks
 * ✅ Security enhancements
 */

import { db } from '@/db';
import { eq, and, desc, sql, or } from 'drizzle-orm';
import logger from '@/utils/logger';
import { cacheManager } from '@/cache/cache-manager';
import { CacheNamespace } from '@/cache/types';
import { cannedResponses } from '../schema';
import type {
  CannedResponse,
  CreateCannedResponseInput,
  UpdateCannedResponseInput,
} from '../types';
import { tryCatchWrapper } from '../middleware/error-handler.middleware';
import { CannedResponseNotFoundError, PermissionDeniedError, ValidationError } from '../errors/support.errors';

export class CannedResponsesService {
  private static readonly CACHE_TTL = 300; // 5 minutes

  /**
   * Create canned response
   */
  static async createResponse(
    data: CreateCannedResponseInput,
    userId: string,
    tenantId: string
  ): Promise<CannedResponse> {
    return tryCatchWrapper(
      async () => {
        logger.info('Creating canned response', { title: data.title, tenantId });

        // Validate input
        if (!data.title?.trim() || data.title.length < 3) {
          throw new ValidationError('Title must be at least 3 characters');
        }
        if (!data.content?.trim() || data.content.length < 10) {
          throw new ValidationError('Content must be at least 10 characters');
        }

        const [response] = await db
          .insert(cannedResponses)
          .values({
            tenantId,
            ownerId: userId,
            title: data.title.trim(),
            content: data.content.trim(),
            category: data.category?.trim(),
            isShared: data.isShared || false,
          })
          .returning();

        // Invalidate cache
        await this.invalidateCache(userId, tenantId);

        logger.info('Canned response created', { responseId: response.id });
        return response as CannedResponse;
      },
      'Failed to create canned response',
      { title: data.title, tenantId }
    );
  }

  /**
   * Get responses for user (personal + shared)
   */
  static async getResponses(userId: string, tenantId: string): Promise<CannedResponse[]> {
    return tryCatchWrapper(
      async () => {
        const cacheKey = `canned:${tenantId}:${userId}`;

        // Try cache first
        const cached = await cacheManager.get<CannedResponse[]>(CacheNamespace.SUPPORT, cacheKey);
        if (cached) {
          return cached;
        }

        // Get personal responses + shared responses
        const responses = await db
          .select()
          .from(cannedResponses)
          .where(
            and(
              eq(cannedResponses.tenantId, tenantId),
              or(
                eq(cannedResponses.ownerId, userId), // Personal
                eq(cannedResponses.isShared, true) // Shared
              )
            )
          )
          .orderBy(desc(cannedResponses.usageCount), desc(cannedResponses.createdAt));

        await cacheManager.set(CacheNamespace.SUPPORT, cacheKey, responses as CannedResponse[], this.CACHE_TTL);

        return responses as CannedResponse[];
      },
      'Failed to get canned responses',
      { userId, tenantId }
    );
  }

  /**
   * Get response by ID
   */
  static async getResponseById(id: string, userId: string, tenantId: string): Promise<CannedResponse | null> {
    return tryCatchWrapper(
      async () => {
        const [response] = await db
          .select()
          .from(cannedResponses)
          .where(
            and(
              eq(cannedResponses.id, id),
              eq(cannedResponses.tenantId, tenantId),
              or(
                eq(cannedResponses.ownerId, userId), // Own response
                eq(cannedResponses.isShared, true) // Shared response
              )
            )
          )
          .limit(1);

        return (response as CannedResponse) || null;
      },
      'Failed to get canned response by ID',
      { responseId: id, userId, tenantId }
    );
  }

  /**
   * Get responses by category
   */
  static async getResponsesByCategory(
    category: string,
    userId: string,
    tenantId: string
  ): Promise<CannedResponse[]> {
    return tryCatchWrapper(
      async () => {
        const responses = await db
          .select()
          .from(cannedResponses)
          .where(
            and(
              eq(cannedResponses.tenantId, tenantId),
              eq(cannedResponses.category, category),
              or(eq(cannedResponses.ownerId, userId), eq(cannedResponses.isShared, true))
            )
          )
          .orderBy(desc(cannedResponses.usageCount));

        return responses as CannedResponse[];
      },
      'Failed to get canned responses by category',
      { category, userId, tenantId }
    );
  }

  /**
   * Update canned response
   */
  static async updateResponse(
    id: string,
    data: UpdateCannedResponseInput,
    userId: string,
    tenantId: string
  ): Promise<CannedResponse> {
    return tryCatchWrapper(
      async () => {
        logger.info('Updating canned response', { responseId: id, tenantId });

        // Validate input
        if (data.title !== undefined && (!data.title.trim() || data.title.length < 3)) {
          throw new ValidationError('Title must be at least 3 characters');
        }
        if (data.content !== undefined && (!data.content.trim() || data.content.length < 10)) {
          throw new ValidationError('Content must be at least 10 characters');
        }

        const updateData: any = { ...data, updatedAt: new Date() };
        if (data.title) updateData.title = data.title.trim();
        if (data.content) updateData.content = data.content.trim();
        if (data.category) updateData.category = data.category.trim();

        // Only owner can update
        const [updated] = await db
          .update(cannedResponses)
          .set(updateData)
          .where(
            and(
              eq(cannedResponses.id, id),
              eq(cannedResponses.ownerId, userId),
              eq(cannedResponses.tenantId, tenantId)
            )
          )
          .returning();

        if (!updated) {
          // Check if response exists
          const [existing] = await db
            .select()
            .from(cannedResponses)
            .where(and(eq(cannedResponses.id, id), eq(cannedResponses.tenantId, tenantId)))
            .limit(1);

          if (!existing) {
            throw new CannedResponseNotFoundError(id);
          } else {
            throw new PermissionDeniedError('You do not have permission to update this canned response');
          }
        }

        // Invalidate cache
        await this.invalidateCache(userId, tenantId);

        logger.info('Canned response updated', { responseId: id });
        return updated as CannedResponse;
      },
      'Failed to update canned response',
      { responseId: id, tenantId }
    );
  }

  /**
   * Delete canned response
   */
  static async deleteResponse(id: string, userId: string, tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        logger.info('Deleting canned response', { responseId: id, tenantId });

        // Only owner can delete
        const result = await db
          .delete(cannedResponses)
          .where(
            and(
              eq(cannedResponses.id, id),
              eq(cannedResponses.ownerId, userId),
              eq(cannedResponses.tenantId, tenantId)
            )
          )
          .returning();

        if (result.length === 0) {
          // Check if response exists
          const [existing] = await db
            .select()
            .from(cannedResponses)
            .where(and(eq(cannedResponses.id, id), eq(cannedResponses.tenantId, tenantId)))
            .limit(1);

          if (!existing) {
            throw new CannedResponseNotFoundError(id);
          } else {
            throw new PermissionDeniedError('You do not have permission to delete this canned response');
          }
        }

        // Invalidate cache
        await this.invalidateCache(userId, tenantId);

        logger.info('Canned response deleted', { responseId: id });
      },
      'Failed to delete canned response',
      { responseId: id, tenantId }
    );
  }

  /**
   * Increment usage count
   */
  static async incrementUsage(id: string, userId: string, tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        const result = await db
          .update(cannedResponses)
          .set({
            usageCount: sql`${cannedResponses.usageCount} + 1`,
          })
          .where(
            and(
              eq(cannedResponses.id, id),
              eq(cannedResponses.tenantId, tenantId),
              or(eq(cannedResponses.ownerId, userId), eq(cannedResponses.isShared, true))
            )
          )
          .returning();

        if (result.length === 0) {
          throw new CannedResponseNotFoundError(id);
        }

        // Invalidate cache
        await this.invalidateCache(userId, tenantId);
      },
      'Failed to increment canned response usage',
      { responseId: id, tenantId }
    );
  }

  /**
   * Get most used responses
   */
  static async getMostUsed(userId: string, tenantId: string, limit: number = 10): Promise<CannedResponse[]> {
    return tryCatchWrapper(
      async () => {
        // Validate limit
        if (limit > 100) {
          throw new ValidationError('Limit cannot exceed 100');
        }

        const responses = await db
          .select()
          .from(cannedResponses)
          .where(
            and(
              eq(cannedResponses.tenantId, tenantId),
              or(eq(cannedResponses.ownerId, userId), eq(cannedResponses.isShared, true))
            )
          )
          .orderBy(desc(cannedResponses.usageCount))
          .limit(limit);

        return responses as CannedResponse[];
      },
      'Failed to get most used canned responses',
      { userId, tenantId, limit }
    );
  }

  /**
   * Invalidate canned responses cache
   */
  private static async invalidateCache(userId: string, tenantId: string): Promise<void> {
    await cacheManager.delete(CacheNamespace.SUPPORT, `canned:${tenantId}:${userId}`);
    // Also invalidate shared responses for all users
    await cacheManager.invalidate({ namespace: CacheNamespace.SUPPORT, pattern: `canned:${tenantId}:*` });
  }
}
