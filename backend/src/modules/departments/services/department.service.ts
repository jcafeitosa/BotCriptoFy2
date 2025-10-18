/**
 * Department Service
 * Business logic for department operations with multi-tenant safety
 */

import { and, eq, ilike, isNull, or } from 'drizzle-orm';
import type {
  CreateDepartmentRequest,
  UpdateDepartmentRequest,
  DepartmentFilter,
} from '../types/department.types';
import { departments } from '../schema/departments.schema';
import {
  invalidateTenantDepartmentCaches,
  invalidateDepartmentStatsCache,
  invalidateMemberActivityCache,
} from '../utils/cache.util';
import {
  createDepartmentSchema,
  updateDepartmentSchema,
  slugSchema,
} from '../validation/department.validation';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '@/utils/errors';
import { getDepartmentsDb } from '../test-helpers/db-access';

type DepartmentRecord = typeof departments.$inferSelect;

/**
 * Normalize department code (uppercase, trimmed) or return null when absent.
 */
function normalizeCode(code?: string | null): string | null {
  if (!code) {
    return null;
  }
  return code.trim().toUpperCase();
}

/**
 * Fetch department ensuring tenant isolation.
 */
async function findDepartmentById(tenantId: string, id: string): Promise<DepartmentRecord> {
  const db = getDepartmentsDb();
  const [department] = await db
    .select()
    .from(departments)
    .where(and(eq(departments.id, id), eq(departments.tenantId, tenantId)))
    .limit(1);

  if (!department) {
    throw new NotFoundError('Department not found', { id, tenantId });
  }

  return department;
}

/**
 * Validate parent department consistency.
 */
async function validateParentDepartment(
  tenantId: string,
  parentId: string | null | undefined,
  currentDepartmentId?: string
) {
  if (!parentId) {
    return;
  }

  if (currentDepartmentId && parentId === currentDepartmentId) {
    throw new ForbiddenError('Department cannot be its own parent', {
      departmentId: currentDepartmentId,
    });
  }

  await findDepartmentById(tenantId, parentId);
}

/**
 * Ensure slug is unique within tenant (case-sensitive using normalized slug).
 */
async function ensureUniqueSlug(tenantId: string, slug: string, excludeId?: string) {
  const db = getDepartmentsDb();
  const existing = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.tenantId, tenantId), eq(departments.slug, slug)))
    .limit(1);

  if (existing.length > 0 && existing[0].id !== excludeId) {
    throw new ConflictError('Department with this slug already exists', {
      tenantId,
      slug,
    });
  }
}

/**
 * Ensure code is unique within tenant when provided.
 */
async function ensureUniqueCode(tenantId: string, code: string | null, excludeId?: string) {
  if (!code) {
    return;
  }

  const db = getDepartmentsDb();
  const existing = await db
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.tenantId, tenantId), eq(departments.code, code)))
    .limit(1);

  if (existing.length > 0 && existing[0].id !== excludeId) {
    throw new ConflictError('Department code already in use for this tenant', {
      tenantId,
      code,
    });
  }
}

/**
 * Build WHERE conditions for list queries.
 */
function buildFilterConditions(tenantId: string, filter?: DepartmentFilter) {
  const conditions = [eq(departments.tenantId, tenantId)];

  if (filter?.type) {
    conditions.push(eq(departments.type, filter.type));
  }

  if (filter?.isActive !== undefined) {
    conditions.push(eq(departments.isActive, filter.isActive));
  }

  if (filter?.parentId !== undefined) {
    if (filter.parentId === null) {
      conditions.push(isNull(departments.parentId));
    } else {
      conditions.push(eq(departments.parentId, filter.parentId));
    }
  }

  if (filter?.search) {
    const term = `%${filter.search.trim().toLowerCase()}%`;
    conditions.push(
      or(
        ilike(departments.name, term),
        ilike(departments.slug, term),
        ilike(departments.description, term),
        ilike(departments.code, term)
      )
    );
  }

  return conditions;
}

/**
 * Get all departments for tenant with optional filters.
 */
export async function getAllDepartments(tenantId: string, filter?: DepartmentFilter) {
  const db = getDepartmentsDb();
  const conditions = buildFilterConditions(tenantId, filter);

  return db
    .select()
    .from(departments)
    .where(and(...conditions))
    .orderBy(departments.name);
}

/**
 * Get departments by tenant (alias for list without filters).
 */
export function getDepartmentsByTenant(tenantId: string) {
  return getAllDepartments(tenantId);
}

/**
 * Get department by ID with tenant validation.
 */
export function getDepartmentById(tenantId: string, id: string) {
  return findDepartmentById(tenantId, id);
}

/**
 * Get department by slug.
 */
export async function getDepartmentBySlug(tenantId: string, slug: string) {
  const normalizedSlug = slugSchema.parse(slug);
  const db = getDepartmentsDb();
  const [department] = await db
    .select()
    .from(departments)
    .where(and(eq(departments.tenantId, tenantId), eq(departments.slug, normalizedSlug)))
    .limit(1);

  if (!department) {
    throw new NotFoundError('Department not found', { tenantId, slug: normalizedSlug });
  }

  return department;
}

/**
 * Create department for tenant.
 */
export async function createDepartment(tenantId: string, request: CreateDepartmentRequest) {
  const payload = createDepartmentSchema.parse(request);
  const slug = payload.slug;
  const code = normalizeCode(payload.code);

  await validateParentDepartment(tenantId, payload.parentId);
  await ensureUniqueSlug(tenantId, slug);
  await ensureUniqueCode(tenantId, code);

  const db = getDepartmentsDb();
  const [department] = await db
    .insert(departments)
    .values({
      tenantId,
      parentId: payload.parentId ?? null,
      name: payload.name.trim(),
      code,
      slug,
      description: payload.description?.trim(),
      type: payload.type,
      settings: payload.settings ?? {},
      metadata: payload.metadata ?? {},
      isActive: true,
    })
    .returning();

  await invalidateTenantDepartmentCaches(tenantId, department.id);
  return department;
}

/**
 * Update department fields.
 */
export async function updateDepartment(
  tenantId: string,
  id: string,
  request: UpdateDepartmentRequest
) {
  if (!request || Object.keys(request).length === 0) {
    throw new BadRequestError('At least one field is required to update the department');
  }

  const payload = updateDepartmentSchema.parse(request);
  const department = await findDepartmentById(tenantId, id);

  if (payload.parentId !== undefined) {
    await validateParentDepartment(tenantId, payload.parentId, id);
  }

  if (payload.slug && payload.slug !== department.slug) {
    await ensureUniqueSlug(tenantId, payload.slug, id);
  }

  const normalizedCode =
    payload.code !== undefined ? normalizeCode(payload.code) : department.code ?? null;
  if (payload.code !== undefined && normalizedCode !== department.code) {
    await ensureUniqueCode(tenantId, normalizedCode, id);
  }

  const db = getDepartmentsDb();
  const [updated] = await db
    .update(departments)
    .set({
      ...(payload.name !== undefined && { name: payload.name.trim() }),
      ...(payload.slug !== undefined && { slug: payload.slug }),
      ...(payload.description !== undefined && { description: payload.description?.trim() }),
      ...(payload.isActive !== undefined && { isActive: payload.isActive }),
      ...(payload.settings !== undefined && { settings: payload.settings }),
      ...(payload.metadata !== undefined && { metadata: payload.metadata }),
      ...(payload.parentId !== undefined && { parentId: payload.parentId ?? null }),
      ...(payload.code !== undefined && { code: normalizedCode }),
      updatedAt: new Date(),
    })
    .where(and(eq(departments.id, id), eq(departments.tenantId, tenantId)))
    .returning();

  if (!updated) {
    throw new NotFoundError('Department not found', { id, tenantId });
  }

  await invalidateTenantDepartmentCaches(tenantId, id);
  return updated;
}

/**
 * Delete department (cascades to members via FK).
 */
export async function deleteDepartment(tenantId: string, id: string) {
  await findDepartmentById(tenantId, id);

  const db = getDepartmentsDb();
  await db.delete(departments).where(and(eq(departments.id, id), eq(departments.tenantId, tenantId)));

  await invalidateTenantDepartmentCaches(tenantId, id);
  return { success: true };
}

/**
 * Toggle department active status.
 */
export async function toggleDepartmentStatus(tenantId: string, id: string) {
  const department = await findDepartmentById(tenantId, id);

  const db = getDepartmentsDb();
  const [updated] = await db
    .update(departments)
    .set({
      isActive: !department.isActive,
      updatedAt: new Date(),
    })
    .where(and(eq(departments.id, id), eq(departments.tenantId, tenantId)))
    .returning();

  if (!updated) {
    throw new NotFoundError('Department not found', { id, tenantId });
  }

  await invalidateTenantDepartmentCaches(tenantId, id);
  return updated;
}

/**
 * Invalidate caches for membership changes.
 * Used by membership service to avoid circular dependencies.
 */
export async function invalidateDepartmentMembershipCaches(
  tenantId: string,
  departmentId: string
) {
  await invalidateDepartmentStatsCache(tenantId, departmentId);
  await invalidateMemberActivityCache(tenantId, departmentId);
}

