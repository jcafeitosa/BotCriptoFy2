/**
 * Knowledge Base Routes
 * API endpoints for knowledge base articles
 *
 * IMPROVEMENTS:
 * ✅ Error handler middleware added
 * ✅ Rate limiting added
 * ✅ Try-catch removed (handled by middleware)
 * ✅ Security enhancements
 * ✅ Role-based access control
 */

import { Elysia, t } from 'elysia';
import { sessionGuard } from '../../auth/middleware/session.middleware';
import { KnowledgeBaseService } from '../services';
import { errorHandler } from '../middleware/error-handler.middleware';
import { rateLimiters } from '../middleware/rate-limit.middleware';
import logger from '@/utils/logger';

/**
 * Helper to check manager role
 */
function checkManagerRole(session: any): boolean {
  const userRoles = session?.user?.roles || [];
  return ['ceo', 'admin', 'support_manager'].some((role) => userRoles.includes(role));
}

export const kbRoutes = new Elysia({ prefix: '/api/v1/support/kb' })
  .use(sessionGuard)
  .use(errorHandler)

  /**
   * POST /api/v1/support/kb/articles
   * Create article (managers only)
   * Rate limit: 60 per minute
   */
  .use(rateLimiters.updateOperations())
  .post(
    '/articles',
    async ({ body, set, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      // Check role
      if (!checkManagerRole(session)) {
        set.status = 403;
        return { success: false, error: 'Insufficient permissions' };
      }

      const article = await KnowledgeBaseService.createArticle(body, userId, tenantId);

      logger.info('KB article created', { articleId: article.id, tenantId });
      return { success: true, data: article };
    },
    {
      body: t.Object({
        title: t.String({ minLength: 3, maxLength: 255 }),
        content: t.String({ minLength: 10 }),
        category: t.String({ maxLength: 100 }),
        tags: t.Optional(t.Array(t.String())),
      }),
    }
  )

  /**
   * GET /api/v1/support/kb/articles
   * List articles
   * Rate limit: 100 per minute
   */
  .use(rateLimiters.listTickets())
  .get('/articles', async ({ query, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const filters = {
      category: query.category,
      isPublished: query.isPublished === 'true' ? true : query.isPublished === 'false' ? false : undefined,
      search: query.search,
      page: query.page ? Number(query.page) : 1,
      limit: query.limit ? Number(query.limit) : 20,
    };

    const result = await KnowledgeBaseService.listArticles(filters, tenantId);

    return { success: true, data: result };
  })

  /**
   * GET /api/v1/support/kb/articles/:id
   * Get article by ID
   */
  .get('/articles/:id', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const article = await KnowledgeBaseService.getArticleById(params.id, tenantId);

    if (!article) {
      set.status = 404;
      return { success: false, error: 'Article not found' };
    }

    // Increment views
    await KnowledgeBaseService.incrementViews(params.id, tenantId);

    return { success: true, data: article };
  })

  /**
   * GET /api/v1/support/kb/search
   * Search articles
   * Rate limit: 30 per minute
   */
  .use(rateLimiters.search())
  .get('/search', async ({ query, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    if (!query.q) {
      return { success: true, data: [] };
    }

    const publishedOnly = query.publishedOnly !== 'false';

    const articles = await KnowledgeBaseService.searchArticles(
      query.q as string,
      tenantId,
      publishedOnly
    );

    return { success: true, data: articles };
  })

  /**
   * PATCH /api/v1/support/kb/articles/:id
   * Update article (managers only)
   * Rate limit: 60 per minute
   */
  .use(rateLimiters.updateOperations())
  .patch(
    '/articles/:id',
    async ({ params, body, set, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      // Check role
      if (!checkManagerRole(session)) {
        set.status = 403;
        return { success: false, error: 'Insufficient permissions' };
      }

      const article = await KnowledgeBaseService.updateArticle(params.id, body, userId, tenantId);

      return { success: true, data: article };
    },
    {
      body: t.Object({
        title: t.Optional(t.String({ minLength: 3, maxLength: 255 })),
        content: t.Optional(t.String({ minLength: 10 })),
        category: t.Optional(t.String({ maxLength: 100 })),
        tags: t.Optional(t.Array(t.String())),
      }),
    }
  )

  /**
   * POST /api/v1/support/kb/articles/:id/publish
   * Publish article (managers only)
   */
  .post('/articles/:id/publish', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    // Check role
    if (!checkManagerRole(session)) {
      set.status = 403;
      return { success: false, error: 'Insufficient permissions' };
    }

    const article = await KnowledgeBaseService.publishArticle(params.id, userId, tenantId);

    return { success: true, data: article };
  })

  /**
   * POST /api/v1/support/kb/articles/:id/unpublish
   * Unpublish article (managers only)
   */
  .post('/articles/:id/unpublish', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    // Check role
    if (!checkManagerRole(session)) {
      set.status = 403;
      return { success: false, error: 'Insufficient permissions' };
    }

    const article = await KnowledgeBaseService.unpublishArticle(params.id, userId, tenantId);

    return { success: true, data: article };
  })

  /**
   * DELETE /api/v1/support/kb/articles/:id
   * Delete article (managers only)
   */
  .delete('/articles/:id', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    // Check role
    if (!checkManagerRole(session)) {
      set.status = 403;
      return { success: false, error: 'Insufficient permissions' };
    }

    await KnowledgeBaseService.deleteArticle(params.id, userId, tenantId);

    return { success: true, message: 'Article deleted successfully' };
  })

  /**
   * POST /api/v1/support/kb/articles/:id/helpful
   * Mark article as helpful/not helpful
   */
  .post(
    '/articles/:id/helpful',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;

      const article = await KnowledgeBaseService.markHelpful(params.id, body.helpful, tenantId);

      return { success: true, data: article };
    },
    {
      body: t.Object({
        helpful: t.Boolean(),
      }),
    }
  );
