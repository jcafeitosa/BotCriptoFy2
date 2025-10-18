/**
 * Department Analytics Routes
 * Routes for department statistics and metrics
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireTenant, requireRole } from '../../auth/middleware/session.middleware';
import { enhancedRateLimitMiddleware } from '../../rate-limiting/middleware/enhanced-rate-limit.middleware';
import {
  getDepartmentStats,
  getTenantDepartmentStats,
  getDepartmentMemberActivity,
  getUserDepartmentSummary,
} from '../services/analytics.service';
import { ForbiddenError } from '@/utils/errors';

const READ_ROLES = ['super_admin', 'ceo', 'admin', 'manager', 'user', 'viewer'];
const MANAGE_ROLES = new Set(['super_admin', 'ceo', 'admin', 'manager']);

function assertAnalyticsAccess(userRoles: string[]) {
  if (!userRoles.some((role) => READ_ROLES.includes(role))) {
    throw new ForbiddenError('User does not have permission to access analytics');
  }
}

export const analyticsRoutes = new Elysia({ prefix: '/api/departments', name: 'department-analytics-routes' })
  .use(sessionGuard)
  .use(requireTenant)
  .use(requireRole(READ_ROLES))
  .use(enhancedRateLimitMiddleware)

  // Get department statistics
  .get(
    '/:id/stats',
    async ({ params, tenantId, userRoles }) => {
      assertAnalyticsAccess(userRoles);
      const stats = await getDepartmentStats(tenantId, params.id);
      return {
        success: true,
        data: stats,
      };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      detail: {
        tags: ['Department Analytics'],
        summary: 'Get department statistics',
        description: 'Get comprehensive statistics for a department',
      },
    }
  )

  // Get tenant-wide department statistics
  .get(
    '/tenant/stats',
    async ({ tenantId, userRoles }) => {
      assertAnalyticsAccess(userRoles);
      const stats = await getTenantDepartmentStats(tenantId);
      return {
        success: true,
        data: stats,
      };
    },
    {
      detail: {
        tags: ['Department Analytics'],
        summary: 'Get tenant department statistics',
        description: 'Get statistics for all departments in the tenant',
      },
    }
  )

  // Get department member activity
  .get(
    '/:id/activity',
    async ({ params, tenantId, userRoles }) => {
      assertAnalyticsAccess(userRoles);
      const activity = await getDepartmentMemberActivity(tenantId, params.id);
      return {
        success: true,
        data: activity,
      };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      detail: {
        tags: ['Department Analytics'],
        summary: 'Get department activity',
        description: 'Get recent member activity for a department',
      },
    }
  )

  // Get user department summary
  .get(
    '/user/:userId/summary',
    async ({ params, tenantId, userRoles }) => {
      assertAnalyticsAccess(userRoles);
      const summary = await getUserDepartmentSummary(tenantId, params.userId);
      return {
        success: true,
        data: summary,
      };
    },
    {
      params: t.Object({
        userId: t.String({ description: 'User ID' }),
      }),
      detail: {
        tags: ['Department Analytics'],
        summary: 'Get user department summary',
        description: 'Get summary of all departments for a user within the tenant',
      },
    }
  );

