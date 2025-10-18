import { db as realDb } from '@/db';

/**
 * Provides database instance for departments module with test override support.
 * Tests can set `global.__DEPARTMENTS_TEST_DB__` to inject stubs.
 */
export function getDepartmentsDb(): any {
  const globalAny = globalThis as unknown as { __DEPARTMENTS_TEST_DB__?: any };
  return globalAny.__DEPARTMENTS_TEST_DB__ ?? realDb;
}

