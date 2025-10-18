/**
 * SLA Routes
 * API endpoints for SLA policy management
 *
 * IMPROVEMENTS:
 * ✅ Error handler middleware added
 * ✅ Rate limiting added
 * ✅ Try-catch removed (handled by middleware)
 * ✅ Security enhancements
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireRole } from '../../auth/middleware/session.middleware';
import { SLAService } from '../services';
import { errorHandler } from '../middleware/error-handler.middleware';
import { rateLimiters } from '../middleware/rate-limit.middleware';
import logger from '@/utils/logger';

export const slaRoutes = new Elysia({ prefix: '/api/v1/support/sla' })
  .use(sessionGuard)
  .use(requireRole(['ceo', 'admin', 'support_manager']))
  .use(errorHandler)

  /**
   * POST /api/v1/support/sla/policies
   * Create SLA policy
   * Rate limit: 60 per minute
   */
  .use(rateLimiters.updateOperations())
  .post(
    '/policies',
    async ({ body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;

      const policy = await SLAService.createSLAPolicy(body, tenantId);

      logger.info('SLA policy created', { policyId: policy.id, tenantId });
      return { success: true, data: policy };
    },
    {
      body: t.Object({
        name: t.String({ minLength: 3, maxLength: 100 }),
        description: t.Optional(t.String()),
        priority: t.Union([t.Literal('low'), t.Literal('medium'), t.Literal('high'), t.Literal('urgent')]),
        firstResponseMinutes: t.Integer({ minimum: 1 }),
        resolutionMinutes: t.Integer({ minimum: 1 }),
        businessHoursOnly: t.Optional(t.Boolean()),
      }),
    }
  )

  /**
   * GET /api/v1/support/sla/policies
   * Get all SLA policies
   * Rate limit: 100 per minute
   */
  .use(rateLimiters.listTickets())
  .get('/policies', async ({ session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const policies = await SLAService.getSLAPolicies(tenantId);

    return { success: true, data: policies };
  })

  /**
   * GET /api/v1/support/sla/policies/:id
   * Get SLA policy by ID
   */
  .get('/policies/:id', async ({ params, set, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const policy = await SLAService.getSLAPolicyById(params.id, tenantId);

    if (!policy) {
      set.status = 404;
      return { success: false, error: 'SLA policy not found' };
    }

    return { success: true, data: policy };
  })

  /**
   * PATCH /api/v1/support/sla/policies/:id
   * Update SLA policy
   */
  .patch(
    '/policies/:id',
    async ({ params, body, session }: any) => {
      const tenantId = (session as any)?.activeOrganizationId;

      const policy = await SLAService.updateSLAPolicy(params.id, body, tenantId);

      return { success: true, data: policy };
    },
    {
      body: t.Object({
        name: t.Optional(t.String({ minLength: 3, maxLength: 100 })),
        description: t.Optional(t.String()),
        firstResponseMinutes: t.Optional(t.Integer({ minimum: 1 })),
        resolutionMinutes: t.Optional(t.Integer({ minimum: 1 })),
        businessHoursOnly: t.Optional(t.Boolean()),
        isActive: t.Optional(t.Boolean()),
      }),
    }
  )

  /**
   * DELETE /api/v1/support/sla/policies/:id
   * Delete SLA policy
   */
  .delete('/policies/:id', async ({ params, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    await SLAService.deleteSLAPolicy(params.id, tenantId);

    return { success: true, message: 'SLA policy deleted successfully' };
  })

  /**
   * GET /api/v1/support/sla/metrics
   * Get SLA metrics
   */
  .get('/metrics', async ({ query, session }) => {
    const tenantId = (session as any)?.activeOrganizationId;

    const dateRange = query.from && query.to
      ? {
          from: new Date(query.from as string),
          to: new Date(query.to as string),
        }
      : undefined;

    const metrics = await SLAService.getSLAMetrics(tenantId, dateRange);

    return { success: true, data: metrics };
  });
