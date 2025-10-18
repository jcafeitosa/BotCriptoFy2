import { cacheManager, CacheNamespace } from '@/cache';

const NAMESPACE = CacheNamespace.DEPARTMENTS;

const TTL = {
  STATS: 120,
  TENANT_STATS: 90,
  ACTIVITY: 60,
  USER_SUMMARY: 90,
} as const;

const keys = {
  stats: (tenantId: string, departmentId: string) => `stats:${tenantId}:${departmentId}`,
  tenantStats: (tenantId: string) => `tenant-stats:${tenantId}`,
  activity: (tenantId: string, departmentId: string) => `activity:${tenantId}:${departmentId}`,
  userSummary: (tenantId: string, userId: string) => `user-summary:${tenantId}:${userId}`,
};

export async function getCachedDepartmentStats<T>(tenantId: string, departmentId: string) {
  return cacheManager.get<T>(NAMESPACE, keys.stats(tenantId, departmentId));
}

export async function setCachedDepartmentStats<T>(
  tenantId: string,
  departmentId: string,
  value: T
) {
  await cacheManager.set(NAMESPACE, keys.stats(tenantId, departmentId), value, TTL.STATS);
}

export async function invalidateDepartmentStatsCache(tenantId: string, departmentId: string) {
  await cacheManager.delete(NAMESPACE, keys.stats(tenantId, departmentId));
}

export async function getCachedTenantStats<T>(tenantId: string) {
  return cacheManager.get<T>(NAMESPACE, keys.tenantStats(tenantId));
}

export async function setCachedTenantStats<T>(tenantId: string, value: T) {
  await cacheManager.set(NAMESPACE, keys.tenantStats(tenantId), value, TTL.TENANT_STATS);
}

export async function invalidateTenantStatsCache(tenantId: string) {
  await cacheManager.delete(NAMESPACE, keys.tenantStats(tenantId));
}

export async function getCachedMemberActivity<T>(tenantId: string, departmentId: string) {
  return cacheManager.get<T>(NAMESPACE, keys.activity(tenantId, departmentId));
}

export async function setCachedMemberActivity<T>(tenantId: string, departmentId: string, value: T) {
  await cacheManager.set(NAMESPACE, keys.activity(tenantId, departmentId), value, TTL.ACTIVITY);
}

export async function invalidateMemberActivityCache(tenantId: string, departmentId: string) {
  await cacheManager.delete(NAMESPACE, keys.activity(tenantId, departmentId));
}

export async function getCachedUserDepartmentSummary<T>(tenantId: string, userId: string) {
  return cacheManager.get<T>(NAMESPACE, keys.userSummary(tenantId, userId));
}

export async function setCachedUserDepartmentSummary<T>(
  tenantId: string,
  userId: string,
  value: T
) {
  await cacheManager.set(NAMESPACE, keys.userSummary(tenantId, userId), value, TTL.USER_SUMMARY);
}

export async function invalidateUserDepartmentSummaryCache(tenantId: string, userId: string) {
  await cacheManager.delete(NAMESPACE, keys.userSummary(tenantId, userId));
}

export async function invalidateTenantDepartmentCaches(
  tenantId: string,
  departmentId?: string,
  userId?: string
) {
  await invalidateTenantStatsCache(tenantId);
  if (departmentId) {
    await invalidateDepartmentStatsCache(tenantId, departmentId);
    await invalidateMemberActivityCache(tenantId, departmentId);
  }
  if (userId) {
    await invalidateUserDepartmentSummaryCache(tenantId, userId);
  }
}

