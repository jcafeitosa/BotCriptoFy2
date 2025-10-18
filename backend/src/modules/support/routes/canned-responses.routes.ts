/**
 * Canned Responses Routes
 * API endpoints for canned response templates
 *
 * IMPROVEMENTS:
 * ✅ Error handler middleware added
 * ✅ Rate limiting added
 * ✅ Try-catch removed (handled by middleware)
 * ✅ Security enhancements
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireRole } from '../../auth/middleware/session.middleware';
import { CannedResponsesService } from '../services';
import { errorHandler } from '../middleware/error-handler.middleware';
import { rateLimiters } from '../middleware/rate-limit.middleware';
import logger from '@/utils/logger';

export const cannedResponsesRoutes = new Elysia({ prefix: '/api/v1/support/canned-responses' })
  .use(sessionGuard)
  .use(requireRole(['ceo', 'admin', 'support_manager', 'support_agent']))
  .use(errorHandler)

  /**
   * POST /api/v1/support/canned-responses
   * Create canned response
   * Rate limit: 60 per minute
   */
  .use(rateLimiters.updateOperations())
  .post(
    '/',
    async ({ body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const response = await CannedResponsesService.createResponse(body, userId, tenantId);

      logger.info('Canned response created', { responseId: response.id, tenantId });
      return { success: true, data: response };
    },
    {
      body: t.Object({
        title: t.String({ minLength: 3, maxLength: 100 }),
        content: t.String({ minLength: 10 }),
        category: t.Optional(t.String({ maxLength: 100 })),
        isShared: t.Optional(t.Boolean()),
      }),
    }
  )

  /**
   * GET /api/v1/support/canned-responses
   * Get user's canned responses (personal + shared)
   * Rate limit: 100 per minute
   */
  .use(rateLimiters.listTickets())
  .get('/', async ({ session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    const responses = await CannedResponsesService.getResponses(userId, tenantId);

    return { success: true, data: responses };
  })

  /**
   * GET /api/v1/support/canned-responses/:id
   * Get canned response by ID
   */
  .get('/:id', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    const response = await CannedResponsesService.getResponseById(params.id, userId, tenantId);

    if (!response) {
      set.status = 404;
      return { success: false, error: 'Canned response not found' };
    }

    return { success: true, data: response };
  })

  /**
   * PATCH /api/v1/support/canned-responses/:id
   * Update canned response (owner only)
   */
  .patch(
    '/:id',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;
      const userId = (session as any)?.userId;

      const response = await CannedResponsesService.updateResponse(params.id, body, userId, tenantId);

      return { success: true, data: response };
    },
    {
      body: t.Object({
        title: t.Optional(t.String({ minLength: 3, maxLength: 100 })),
        content: t.Optional(t.String({ minLength: 10 })),
        category: t.Optional(t.String({ maxLength: 100 })),
        isShared: t.Optional(t.Boolean()),
      }),
    }
  )

  /**
   * DELETE /api/v1/support/canned-responses/:id
   * Delete canned response (owner only)
   */
  .delete('/:id', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    await CannedResponsesService.deleteResponse(params.id, userId, tenantId);

    return { success: true, message: 'Canned response deleted successfully' };
  })

  /**
   * POST /api/v1/support/canned-responses/:id/use
   * Increment usage count
   */
  .post('/:id/use', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;
    const userId = (session as any)?.userId;

    await CannedResponsesService.incrementUsage(params.id, userId, tenantId);

    return { success: true, message: 'Usage count incremented' };
  });
