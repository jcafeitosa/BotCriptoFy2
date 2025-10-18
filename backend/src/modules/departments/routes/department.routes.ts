/**
 * Department Routes
 * Routes for department management with tenant isolation
 */

import { Elysia, t } from 'elysia';
import { sessionGuard, requireTenant, requireRole } from '../../auth/middleware/session.middleware';
import { enhancedRateLimitMiddleware } from '../../rate-limiting/middleware/enhanced-rate-limit.middleware';
import {
  getAllDepartments,
  getDepartmentById,
  getDepartmentBySlug,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  toggleDepartmentStatus,
} from '../services/department.service';
import { ForbiddenError } from '@/utils/errors';

const READ_ROLES = ['super_admin', 'ceo', 'admin', 'manager', 'user', 'viewer'];
const MANAGE_ROLES = new Set(['super_admin', 'ceo', 'admin', 'manager']);

function assertManageAccess(userRoles: string[]) {
  if (!userRoles.some((role) => MANAGE_ROLES.has(role))) {
    throw new ForbiddenError('User does not have permission to manage departments');
  }
}

function parseIsActive(value?: string) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

/**
 * Department routes plugin
 */
export const departmentRoutes = new Elysia({ prefix: '/api/departments', name: 'department-routes' })
  .use(sessionGuard)
  .use(requireTenant)
  .use(requireRole(READ_ROLES))
  .use(enhancedRateLimitMiddleware)

  // Get all departments with optional filters
  .get(
    '/',
    async ({ query, tenantId }) => {
      const departments = await getAllDepartments(tenantId, {
        type: query.type as any,
        isActive: parseIsActive(query.isActive),
        search: query.search,
        parentId: query.parentId === 'null' ? null : query.parentId,
      });

      return {
        success: true,
        data: departments,
        total: departments.length,
      };
    },
    {
      query: t.Object({
        type: t.Optional(t.String({ description: 'Filter by department type' })),
        isActive: t.Optional(t.String({ description: 'Filter by active status (true/false)' })),
        search: t.Optional(t.String({ description: 'Search term (name, slug, code)' })),
        parentId: t.Optional(t.String({ description: 'Parent department ID or "null" for roots' })),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'List departments',
        description: 'Get list of all departments for the authenticated tenant',
      },
    }
  )

  // Get department by ID
  .get(
    '/:id',
    async ({ params, tenantId }) => {
      const department = await getDepartmentById(tenantId, params.id);
      return { success: true, data: department };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Get department by ID',
        description: 'Get department details within the authenticated tenant',
      },
    }
  )

  // Get department by slug (tenant taken from context)
  .get(
    '/slug/:slug',
    async ({ params, tenantId }) => {
      const department = await getDepartmentBySlug(tenantId, params.slug);
      return { success: true, data: department };
    },
    {
      params: t.Object({
        slug: t.String({ description: 'Department slug' }),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Get department by slug',
        description: 'Get department by slug within the authenticated tenant',
      },
    }
  )

  // Create department
  .post(
    '/',
    async ({ body, tenantId, userRoles }) => {
      assertManageAccess(userRoles);
      const department = await createDepartment(tenantId, body as any);
      return {
        success: true,
        message: 'Department created successfully',
        data: department,
      };
    },
    {
      body: t.Object({
        name: t.String({ description: 'Department name' }),
        slug: t.String({ description: 'Department slug (unique within tenant)' }),
        code: t.Optional(t.String({ description: 'Short department code (uppercase, optional)' })),
        description: t.Optional(t.String({ description: 'Department description' })),
        parentId: t.Optional(t.String({ description: 'Parent department ID (optional)' })),
        type: t.Union(
          [
            t.Literal('ceo'),
            t.Literal('financial'),
            t.Literal('marketing'),
            t.Literal('sales'),
            t.Literal('security'),
            t.Literal('sac'),
            t.Literal('audit'),
            t.Literal('documents'),
            t.Literal('configurations'),
            t.Literal('subscriptions'),
          ],
          { description: 'Department type' }
        ),
        settings: t.Optional(t.Record(t.String(), t.Any(), { description: 'Department settings' })),
        metadata: t.Optional(t.Record(t.String(), t.Any(), { description: 'Department metadata' })),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Create department',
        description: 'Create a new department for the authenticated tenant',
      },
    }
  )

  // Update department
  .put(
    '/:id',
    async ({ params, body, tenantId, userRoles }) => {
      assertManageAccess(userRoles);
      const department = await updateDepartment(tenantId, params.id, body);
      return {
        success: true,
        message: 'Department updated successfully',
        data: department,
      };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      body: t.Object({
        name: t.Optional(t.String({ description: 'Department name' })),
        slug: t.Optional(t.String({ description: 'Department slug' })),
        code: t.Optional(t.String({ description: 'Department code' })),
        description: t.Optional(t.String({ description: 'Department description' })),
        isActive: t.Optional(t.Boolean({ description: 'Active status' })),
        parentId: t.Optional(t.Union([t.String(), t.Null()], { description: 'New parent department ID' })),
        settings: t.Optional(t.Record(t.String(), t.Any(), { description: 'Department settings' })),
        metadata: t.Optional(t.Record(t.String(), t.Any(), { description: 'Department metadata' })),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Update department',
        description: 'Update department details within the authenticated tenant',
      },
    }
  )

  // Delete department
  .delete(
    '/:id',
    async ({ params, tenantId, userRoles }) => {
      assertManageAccess(userRoles);
      await deleteDepartment(tenantId, params.id);
      return {
        success: true,
        message: 'Department deleted successfully',
      };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Delete department',
        description: 'Delete a department within the authenticated tenant',
      },
    }
  )

  // Toggle department status
  .patch(
    '/:id/toggle-status',
    async ({ params, tenantId, userRoles }) => {
      assertManageAccess(userRoles);
      const department = await toggleDepartmentStatus(tenantId, params.id);
      return {
        success: true,
        message: `Department ${department.isActive ? 'activated' : 'deactivated'} successfully`,
        data: department,
      };
    },
    {
      params: t.Object({
        id: t.String({ description: 'Department ID' }),
      }),
      detail: {
        tags: ['Departments'],
        summary: 'Toggle department status',
        description: 'Activate or deactivate a department within the authenticated tenant',
      },
    }
  );

