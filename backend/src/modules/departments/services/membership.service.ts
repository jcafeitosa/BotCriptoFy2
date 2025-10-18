/**
 * Department Membership Service
 * Manages user assignments to departments with tenant safety
 */

import { and, eq } from 'drizzle-orm';
import { departmentMembers, departments } from '../schema/departments.schema';
import { users } from '../../auth/schema/auth.schema';
import { tenantMembers } from '../../tenants/schema/tenants.schema';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '@/utils/errors';
import { getDepartmentsDb } from '../test-helpers/db-access';
import { invalidateTenantDepartmentCaches } from '../utils/cache.util';
import { getDepartmentById } from './department.service';

type MemberRole = 'manager' | 'member' | 'viewer';

interface MembershipRecord {
  id: string;
  departmentId: string;
  userId: string;
  isActive: boolean;
}

async function ensureUserExists(userId: string) {
  const db = getDepartmentsDb();
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new NotFoundError('User not found', { userId });
  }
}

async function ensureTenantMembership(tenantId: string, userId: string) {
  const db = getDepartmentsDb();
  const [membership] = await db
    .select({ id: tenantMembers.id, status: tenantMembers.status })
    .from(tenantMembers)
    .where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId)))
    .limit(1);

  if (!membership) {
    throw new ForbiddenError('User is not a member of this tenant', { tenantId, userId });
  }

  if (membership.status !== 'active') {
    throw new ForbiddenError('Tenant membership is not active for this user', {
      tenantId,
      userId,
      status: membership.status,
    });
  }
}

async function findDepartmentMember(
  tenantId: string,
  departmentId: string,
  userId: string
): Promise<MembershipRecord | null> {
  const db = getDepartmentsDb();

  const [record] = await db
    .select({
      id: departmentMembers.id,
      departmentId: departmentMembers.departmentId,
      userId: departmentMembers.userId,
      isActive: departmentMembers.isActive,
    })
    .from(departmentMembers)
    .where(
      and(
        eq(departmentMembers.departmentId, departmentId),
        eq(departmentMembers.userId, userId)
      )
    )
    .limit(1);

  if (!record) {
    return null;
  }

  // Ensure department belongs to tenant (will throw if not)
  await getDepartmentById(tenantId, departmentId);
  return record;
}

/**
 * Add user to department
 */
export async function addMemberToDepartment(params: {
  tenantId: string;
  departmentId: string;
  userId: string;
  role: MemberRole;
  assignedBy: string;
}) {
  await getDepartmentById(params.tenantId, params.departmentId);
  await ensureUserExists(params.userId);
  await ensureTenantMembership(params.tenantId, params.userId);
  await ensureTenantMembership(params.tenantId, params.assignedBy);

  const existing = await findDepartmentMember(params.tenantId, params.departmentId, params.userId);
  if (existing) {
    throw new ConflictError('User is already a member of this department', {
      departmentId: params.departmentId,
      userId: params.userId,
    });
  }

  const db = getDepartmentsDb();
  const [member] = await db
    .insert(departmentMembers)
    .values({
      departmentId: params.departmentId,
      userId: params.userId,
      role: params.role,
      assignedBy: params.assignedBy,
      isActive: true,
    })
    .returning();

  await invalidateTenantDepartmentCaches(params.tenantId, params.departmentId, params.userId);
  return member;
}

/**
 * Remove user from department
 */
export async function removeMemberFromDepartment(
  tenantId: string,
  departmentId: string,
  userId: string
) {
  const member = await findDepartmentMember(tenantId, departmentId, userId);

  if (!member) {
    throw new NotFoundError('Member not found in this department', {
      departmentId,
      userId,
    });
  }

  const db = getDepartmentsDb();
  await db
    .delete(departmentMembers)
    .where(
      and(
        eq(departmentMembers.departmentId, departmentId),
        eq(departmentMembers.userId, userId)
      )
    );

  await invalidateTenantDepartmentCaches(tenantId, departmentId, userId);
  return { success: true };
}

/**
 * Update member role
 */
export async function updateMemberRole(params: {
  tenantId: string;
  departmentId: string;
  userId: string;
  role: MemberRole;
}) {
  const member = await findDepartmentMember(params.tenantId, params.departmentId, params.userId);
  if (!member) {
    throw new NotFoundError('Member not found in this department', {
      departmentId: params.departmentId,
      userId: params.userId,
    });
  }

  const db = getDepartmentsDb();
  const [updated] = await db
    .update(departmentMembers)
    .set({ role: params.role })
    .where(eq(departmentMembers.id, member.id))
    .returning();

  await invalidateTenantDepartmentCaches(params.tenantId, params.departmentId, params.userId);
  return updated;
}

/**
 * Get department members (ensures tenant ownership).
 */
export async function getDepartmentMembers(tenantId: string, departmentId: string) {
  await getDepartmentById(tenantId, departmentId);

  const db = getDepartmentsDb();
  return db
    .select({
      id: departmentMembers.id,
      userId: departmentMembers.userId,
      role: departmentMembers.role,
      isActive: departmentMembers.isActive,
      assignedAt: departmentMembers.assignedAt,
      assignedBy: departmentMembers.assignedBy,
      userName: users.name,
      userEmail: users.email,
    })
    .from(departmentMembers)
    .leftJoin(users, eq(departmentMembers.userId, users.id))
    .where(eq(departmentMembers.departmentId, departmentId));
}

/**
 * Get user departments for tenant.
 */
export async function getUserDepartments(tenantId: string, userId: string) {
  await ensureTenantMembership(tenantId, userId);

  const db = getDepartmentsDb();
  return db
    .select({
      id: departmentMembers.id,
      departmentId: departmentMembers.departmentId,
      role: departmentMembers.role,
      isActive: departmentMembers.isActive,
      assignedAt: departmentMembers.assignedAt,
      departmentName: departments.name,
      departmentSlug: departments.slug,
      departmentType: departments.type,
    })
    .from(departmentMembers)
    .innerJoin(
      departments,
      and(
        eq(departmentMembers.departmentId, departments.id),
        eq(departments.tenantId, tenantId)
      )
    )
    .where(eq(departmentMembers.userId, userId));
}

/**
 * Check if user is active member.
 */
export async function isUserMemberOfDepartment(
  tenantId: string,
  userId: string,
  departmentId: string
): Promise<boolean> {
  const member = await findDepartmentMember(tenantId, departmentId, userId);
  return !!member && member.isActive;
}

/**
 * Get member role in department.
 */
export async function getMemberRole(
  tenantId: string,
  userId: string,
  departmentId: string
): Promise<MemberRole | null> {
  const db = getDepartmentsDb();
  const [member] = await db
    .select({
      role: departmentMembers.role,
      isActive: departmentMembers.isActive,
    })
    .from(departmentMembers)
    .innerJoin(
      departments,
      and(
        eq(departmentMembers.departmentId, departments.id),
        eq(departments.tenantId, tenantId)
      )
    )
    .where(
      and(
        eq(departmentMembers.userId, userId),
        eq(departmentMembers.departmentId, departmentId)
      )
    )
    .limit(1);

  if (!member || !member.isActive) {
    return null;
  }

  return member.role as MemberRole;
}

/**
 * Toggle member active status.
 */
export async function toggleMemberStatus(
  tenantId: string,
  departmentId: string,
  userId: string
) {
  const member = await findDepartmentMember(tenantId, departmentId, userId);

  if (!member) {
    throw new NotFoundError('Member not found', { departmentId, userId });
  }

  const db = getDepartmentsDb();
  const [updated] = await db
    .update(departmentMembers)
    .set({ isActive: !member.isActive })
    .where(eq(departmentMembers.id, member.id))
    .returning();

  await invalidateTenantDepartmentCaches(tenantId, departmentId, userId);

  return updated;
}
