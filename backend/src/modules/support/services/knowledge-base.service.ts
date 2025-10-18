/**
 * Knowledge Base Service - IMPROVED VERSION
 * Self-service articles and documentation management
 *
 * IMPROVEMENTS:
 * ✅ Custom error classes (ArticleNotFoundError, ValidationError)
 * ✅ SQL injection prevention (safeLikeQuery, sanitizeSearchInput)
 * ✅ Try-catch wrapper for consistent error handling
 * ✅ Input validation and pagination limits
 * ✅ Security enhancements
 */

import { db } from '@/db';
import { eq, and, desc, sql, or } from 'drizzle-orm';
import logger from '@/utils/logger';
import { cacheManager } from '@/cache/cache-manager';
import { CacheNamespace } from '@/cache/types';
import { knowledgeBaseArticles } from '../schema';
import type {
  KnowledgeBaseArticle,
  CreateArticleInput,
  UpdateArticleInput,
  ArticleFilters,
} from '../types';
import { tryCatchWrapper } from '../middleware/error-handler.middleware';
import { safeLikeQuery, sanitizeSearchInput, validatePaginationLimits } from '../utils/sql-helpers';
import { ArticleNotFoundError, ValidationError } from '../errors/support.errors';

export class KnowledgeBaseService {
  private static readonly CACHE_TTL = 900; // 15 minutes

  /**
   * Create new article
   */
  static async createArticle(
    data: CreateArticleInput,
    userId: string,
    tenantId: string
  ): Promise<KnowledgeBaseArticle> {
    return tryCatchWrapper(
      async () => {
        logger.info('Creating knowledge base article', { title: data.title, tenantId });

        // Validate input
        if (!data.title?.trim() || data.title.length < 3) {
          throw new ValidationError('Title must be at least 3 characters');
        }
        if (!data.content?.trim() || data.content.length < 10) {
          throw new ValidationError('Content must be at least 10 characters');
        }

        const [article] = await db
          .insert(knowledgeBaseArticles)
          .values({
            tenantId,
            authorId: userId,
            title: data.title.trim(),
            content: data.content.trim(),
            category: data.category?.trim(),
            tags: data.tags || [],
            isPublished: false,
          })
          .returning();

        // Invalidate cache
        await this.invalidateCache(tenantId);

        logger.info('Article created', { articleId: article.id });
        return article as KnowledgeBaseArticle;
      },
      'Failed to create knowledge base article',
      { title: data.title, tenantId }
    );
  }

  /**
   * Get article by ID
   */
  static async getArticleById(id: string, tenantId: string): Promise<KnowledgeBaseArticle | null> {
    return tryCatchWrapper(
      async () => {
        const cacheKey = `kb:article:${id}`;

        // Try cache first
        const cached = await cacheManager.get<KnowledgeBaseArticle>(CacheNamespace.SUPPORT, cacheKey);
        if (cached) {
          return cached;
        }

        const [article] = await db
          .select()
          .from(knowledgeBaseArticles)
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)))
          .limit(1);

        if (article) {
          await cacheManager.set(CacheNamespace.SUPPORT, cacheKey, article as KnowledgeBaseArticle, this.CACHE_TTL);
        }

        return (article as KnowledgeBaseArticle) || null;
      },
      'Failed to get article',
      { articleId: id, tenantId }
    );
  }

  /**
   * List articles with filters
   */
  static async listArticles(
    filters: ArticleFilters,
    tenantId: string
  ): Promise<{
    articles: KnowledgeBaseArticle[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    return tryCatchWrapper(
      async () => {
        const page = filters.page || 1;
        const limit = filters.limit || 20;

        // Validate pagination
        validatePaginationLimits(page, limit);

        const offset = (page - 1) * limit;

        const conditions = [eq(knowledgeBaseArticles.tenantId, tenantId)];

        // Apply filters
        if (filters.category) {
          conditions.push(eq(knowledgeBaseArticles.category, filters.category));
        }

        if (filters.isPublished !== undefined) {
          conditions.push(eq(knowledgeBaseArticles.isPublished, filters.isPublished));
        }

        // SQL injection prevention
        if (filters.search) {
          const sanitized = sanitizeSearchInput(filters.search);
          const searchCondition = or(
            safeLikeQuery(knowledgeBaseArticles.title, sanitized),
            safeLikeQuery(knowledgeBaseArticles.content, sanitized)
          );
          if (searchCondition) {
            conditions.push(searchCondition);
          }
        }

        // Get total count
        const [countResult] = await db
          .select({ count: sql<number>`count(*)` })
          .from(knowledgeBaseArticles)
          .where(and(...conditions));

        const total = Number(countResult?.count || 0);

        // Get articles
        const results = await db
          .select()
          .from(knowledgeBaseArticles)
          .where(and(...conditions))
          .orderBy(desc(knowledgeBaseArticles.createdAt))
          .limit(limit)
          .offset(offset);

        return {
          articles: results as KnowledgeBaseArticle[],
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        };
      },
      'Failed to list articles',
      { tenantId, filters }
    );
  }

  /**
   * Search articles
   */
  static async searchArticles(
    query: string,
    tenantId: string,
    publishedOnly: boolean = true
  ): Promise<KnowledgeBaseArticle[]> {
    return tryCatchWrapper(
      async () => {
        logger.info('Searching articles', { query, tenantId });

        // Sanitize search query
        const sanitized = sanitizeSearchInput(query);

        const conditions = [
          eq(knowledgeBaseArticles.tenantId, tenantId),
          or(
            safeLikeQuery(knowledgeBaseArticles.title, sanitized),
            safeLikeQuery(knowledgeBaseArticles.content, sanitized),
            sql`${knowledgeBaseArticles.tags}::text ILIKE ${`%${sanitized}%`}`
          ),
        ];

        if (publishedOnly) {
          conditions.push(eq(knowledgeBaseArticles.isPublished, true));
        }

        const results = await db
          .select()
          .from(knowledgeBaseArticles)
          .where(and(...conditions))
          .orderBy(desc(knowledgeBaseArticles.viewsCount))
          .limit(50);

        return results as KnowledgeBaseArticle[];
      },
      'Failed to search articles',
      { query, tenantId, publishedOnly }
    );
  }

  /**
   * Update article
   */
  static async updateArticle(
    id: string,
    data: UpdateArticleInput,
    userId: string,
    tenantId: string
  ): Promise<KnowledgeBaseArticle> {
    return tryCatchWrapper(
      async () => {
        logger.info('Updating article', { articleId: id, tenantId });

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

        const [updated] = await db
          .update(knowledgeBaseArticles)
          .set(updateData)
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new ArticleNotFoundError(id);
        }

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);

        logger.info('Article updated', { articleId: id });
        return updated as KnowledgeBaseArticle;
      },
      'Failed to update article',
      { articleId: id, tenantId }
    );
  }

  /**
   * Publish article
   */
  static async publishArticle(id: string, userId: string, tenantId: string): Promise<KnowledgeBaseArticle> {
    return tryCatchWrapper(
      async () => {
        logger.info('Publishing article', { articleId: id, tenantId });

        const [updated] = await db
          .update(knowledgeBaseArticles)
          .set({
            isPublished: true,
            publishedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new ArticleNotFoundError(id);
        }

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);

        logger.info('Article published', { articleId: id });
        return updated as KnowledgeBaseArticle;
      },
      'Failed to publish article',
      { articleId: id, tenantId }
    );
  }

  /**
   * Unpublish article
   */
  static async unpublishArticle(id: string, userId: string, tenantId: string): Promise<KnowledgeBaseArticle> {
    return tryCatchWrapper(
      async () => {
        logger.info('Unpublishing article', { articleId: id, tenantId });

        const [updated] = await db
          .update(knowledgeBaseArticles)
          .set({
            isPublished: false,
            updatedAt: new Date(),
          })
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new ArticleNotFoundError(id);
        }

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);

        logger.info('Article unpublished', { articleId: id });
        return updated as KnowledgeBaseArticle;
      },
      'Failed to unpublish article',
      { articleId: id, tenantId }
    );
  }

  /**
   * Delete article
   */
  static async deleteArticle(id: string, userId: string, tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        logger.info('Deleting article', { articleId: id, tenantId });

        await db
          .delete(knowledgeBaseArticles)
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)));

        // Invalidate cache
        await this.invalidateCache(tenantId);
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);

        logger.info('Article deleted', { articleId: id });
      },
      'Failed to delete article',
      { articleId: id, tenantId }
    );
  }

  /**
   * Mark article as helpful/not helpful
   */
  static async markHelpful(id: string, isHelpful: boolean, tenantId: string): Promise<KnowledgeBaseArticle> {
    return tryCatchWrapper(
      async () => {
        logger.info('Marking article feedback', { articleId: id, isHelpful });

        const field = isHelpful ? 'helpfulCount' : 'notHelpfulCount';

        const [updated] = await db
          .update(knowledgeBaseArticles)
          .set({
            [field]: sql`${knowledgeBaseArticles[field]} + 1`,
            updatedAt: new Date(),
          })
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)))
          .returning();

        if (!updated) {
          throw new ArticleNotFoundError(id);
        }

        // Invalidate cache
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);

        return updated as KnowledgeBaseArticle;
      },
      'Failed to mark article feedback',
      { articleId: id, isHelpful, tenantId }
    );
  }

  /**
   * Increment article views
   */
  static async incrementViews(id: string, tenantId: string): Promise<void> {
    return tryCatchWrapper(
      async () => {
        await db
          .update(knowledgeBaseArticles)
          .set({
            viewsCount: sql`${knowledgeBaseArticles.viewsCount} + 1`,
          })
          .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.tenantId, tenantId)));

        // Invalidate cache
        await cacheManager.delete(CacheNamespace.SUPPORT, `kb:article:${id}`);
      },
      'Failed to increment article views',
      { articleId: id, tenantId }
    );
  }

  /**
   * Get popular articles
   */
  static async getPopularArticles(tenantId: string, limit: number = 10): Promise<KnowledgeBaseArticle[]> {
    return tryCatchWrapper(
      async () => {
        // Validate limit
        if (limit > 100) {
          throw new ValidationError('Limit cannot exceed 100');
        }

        const articles = await db
          .select()
          .from(knowledgeBaseArticles)
          .where(and(eq(knowledgeBaseArticles.tenantId, tenantId), eq(knowledgeBaseArticles.isPublished, true)))
          .orderBy(desc(knowledgeBaseArticles.viewsCount))
          .limit(limit);

        return articles as KnowledgeBaseArticle[];
      },
      'Failed to get popular articles',
      { tenantId, limit }
    );
  }

  /**
   * Get articles by category
   */
  static async getArticlesByCategory(category: string, tenantId: string): Promise<KnowledgeBaseArticle[]> {
    return tryCatchWrapper(
      async () => {
        const articles = await db
          .select()
          .from(knowledgeBaseArticles)
          .where(
            and(
              eq(knowledgeBaseArticles.tenantId, tenantId),
              eq(knowledgeBaseArticles.category, category),
              eq(knowledgeBaseArticles.isPublished, true)
            )
          )
          .orderBy(desc(knowledgeBaseArticles.createdAt));

        return articles as KnowledgeBaseArticle[];
      },
      'Failed to get articles by category',
      { category, tenantId }
    );
  }

  /**
   * Invalidate knowledge base cache
   */
  private static async invalidateCache(_tenantId: string): Promise<void> {
    await cacheManager.invalidate({ namespace: CacheNamespace.SUPPORT, pattern: `kb:*` });
  }
}
