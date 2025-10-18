/**
 * Department Analytics Service
 * Provides statistics and metrics for departments
 */

import { count, and, eq, sql, desc } from 'drizzle-orm';
import { departments, departmentMembers } from '../schema/departments.schema';
import {
  getCachedDepartmentStats,
  setCachedDepartmentStats,
  getCachedTenantStats,
  setCachedTenantStats,
  getCachedMemberActivity,
  setCachedMemberActivity,
  getCachedUserDepartmentSummary,
  setCachedUserDepartmentSummary,
} from '../utils/cache.util';
import { getDepartmentsDb } from '../test-helpers/db-access';
import { getDepartmentById } from './department.service';

interface DepartmentStatsResult {
  department: {
    id: string;
    name: string;
    slug: string;
    code?: string | null;
    type: string;
    isActive: boolean;
  };
  metrics: {
    totalMembers: number;
    activeMembers: number;
    inactiveMembers: number;
    membersByRole: Array<{ role: string; count: number }>;
  };
}

interface TenantStatsResult {
  totalDepartments: number;
  activeDepartments: number;
  inactiveDepartments: number;
  departmentsByType: Array<{ type: string; count: number }>;
  totalUniqueMembers: number;
}

interface DepartmentActivityResult {
  recentMembers: Array<{
    userId: string;
    role: string;
    assignedAt: Date | null;
  }>;
  recentMemberCount: number;
}

interface UserDepartmentSummaryResult {
  totalDepartments: number;
  activeDepartments: number;
  inactiveDepartments: number;
  roleBreakdown: Record<string, number>;
  departments: Array<{
    departmentId: string;
    departmentName: string | null;
    departmentType: string | null;
    role: string;
    isActive: boolean;
  }>;
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return Number(value ?? 0);
}

/**
 * Get department statistics with caching and tenant validation
 */
export async function getDepartmentStats(
  tenantId: string,
  departmentId: string
): Promise<DepartmentStatsResult> {
  const cached = await getCachedDepartmentStats<DepartmentStatsResult>(tenantId, departmentId);
  if (cached) {
    return cached;
  }

  const db = getDepartmentsDb();
  const department = await getDepartmentById(tenantId, departmentId);

  const [memberCount] = await db
    .select({ count: count() })
    .from(departmentMembers)
    .where(eq(departmentMembers.departmentId, departmentId));

  const [activeMemberCount] = await db
    .select({ count: count() })
    .from(departmentMembers)
    .where(
      and(
        eq(departmentMembers.departmentId, departmentId),
        eq(departmentMembers.isActive, true)
      )
    );

  const membersByRole = await db
    .select({
      role: departmentMembers.role,
      count: count(),
    })
    .from(departmentMembers)
    .where(eq(departmentMembers.departmentId, departmentId))
    .groupBy(departmentMembers.role);

  const result: DepartmentStatsResult = {
    department: {
      id: department.id,
      name: department.name,
      slug: department.slug,
      code: department.code,
      type: department.type,
      isActive: department.isActive,
    },
    metrics: {
      totalMembers: toNumber(memberCount?.count),
      activeMembers: toNumber(activeMemberCount?.count),
      inactiveMembers:
        toNumber(memberCount?.count) - toNumber(activeMemberCount?.count),
      membersByRole: membersByRole.map((r) => ({
        role: r.role,
        count: toNumber(r.count),
      })),
    },
  };

  await setCachedDepartmentStats(tenantId, departmentId, result);
  return result;
}

/**
 * Tenant-wide department statistics with caching
 */
export async function getTenantDepartmentStats(
  tenantId: string
): Promise<TenantStatsResult> {
  const cached = await getCachedTenantStats<TenantStatsResult>(tenantId);
  if (cached) {
    return cached;
  }

  const db = getDepartmentsDb();

  const [deptCount] = await db
    .select({ count: count() })
    .from(departments)
    .where(eq(departments.tenantId, tenantId));

  const [activeDeptCount] = await db
    .select({ count: count() })
    .from(departments)
    .where(and(eq(departments.tenantId, tenantId), eq(departments.isActive, true)));

  const deptsByType = await db
    .select({
      type: departments.type,
      count: count(),
    })
    .from(departments)
    .where(eq(departments.tenantId, tenantId))
    .groupBy(departments.type);

  const [totalMembers] = await db
    .select({ count: sql<number>`count(distinct ${departmentMembers.userId})` })
    .from(departmentMembers)
    .innerJoin(departments, eq(departmentMembers.departmentId, departments.id))
    .where(eq(departments.tenantId, tenantId));

  const result: TenantStatsResult = {
    totalDepartments: toNumber(deptCount?.count),
    activeDepartments: toNumber(activeDeptCount?.count),
    inactiveDepartments:
      toNumber(deptCount?.count) - toNumber(activeDeptCount?.count),
    departmentsByType: deptsByType.map((d) => ({
      type: d.type,
      count: toNumber(d.count),
    })),
    totalUniqueMembers: toNumber(totalMembers?.count),
  };

  await setCachedTenantStats(tenantId, result);
  return result;
}

/**
 * Recent department member activity with caching
 */
export async function getDepartmentMemberActivity(
  tenantId: string,
  departmentId: string
): Promise<DepartmentActivityResult> {
  const cached = await getCachedMemberActivity<DepartmentActivityResult>(tenantId, departmentId);
  if (cached) {
    return cached;
  }

  await getDepartmentById(tenantId, departmentId);
  const db = getDepartmentsDb();

  const recentMembers = await db
    .select({
      userId: departmentMembers.userId,
      role: departmentMembers.role,
      assignedAt: departmentMembers.assignedAt,
    })
    .from(departmentMembers)
    .where(eq(departmentMembers.departmentId, departmentId))
    .orderBy(desc(departmentMembers.assignedAt))
    .limit(10);

  const result: DepartmentActivityResult = {
    recentMembers,
    recentMemberCount: recentMembers.length,
  };

  await setCachedMemberActivity(tenantId, departmentId, result);
  return result;
}

/**
 * Summary of user departments within a tenant
 */
export async function getUserDepartmentSummary(
  tenantId: string,
  userId: string
): Promise<UserDepartmentSummaryResult> {
  const cached = await getCachedUserDepartmentSummary<UserDepartmentSummaryResult>(
    tenantId,
    userId
  );
  if (cached) {
    return cached;
  }

  const db = getDepartmentsDb();
  const userDepts = await db
    .select({
      departmentId: departmentMembers.departmentId,
      departmentName: departments.name,
      departmentType: departments.type,
      role: departmentMembers.role,
      isActive: departmentMembers.isActive,
    })
    .from(departmentMembers)
    .innerJoin(
      departments,
      and(eq(departmentMembers.departmentId, departments.id), eq(departments.tenantId, tenantId))
    )
    .where(eq(departmentMembers.userId, userId));

  const activeCount = userDepts.filter((d) => d.isActive).length;
  const roleBreakdown = userDepts.reduce((acc, dept) => {
    const role = dept.role || 'unknown';
    acc[role] = (acc[role] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const result: UserDepartmentSummaryResult = {
    totalDepartments: userDepts.length,
    activeDepartments: activeCount,
    inactiveDepartments: userDepts.length - activeCount,
    roleBreakdown,
    departments: userDepts,
  };

  await setCachedUserDepartmentSummary(tenantId, userId, result);
  return result;
}

