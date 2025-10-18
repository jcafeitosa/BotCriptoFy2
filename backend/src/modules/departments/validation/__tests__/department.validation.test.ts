import { describe, it, expect } from 'bun:test';
import {
  createDepartmentSchema,
  updateDepartmentSchema,
  departmentFilterSchema,
} from '../department.validation';

describe('department.validation schemas', () => {
  it('lowercases slug on create', () => {
    const result = createDepartmentSchema.parse({
      name: 'Marketing',
      slug: 'MARKETING-GLOBAL',
      type: 'marketing',
    });
    expect(result.slug).toBe('marketing-global');
  });

  it('accepts optional code when matching pattern', () => {
    const result = createDepartmentSchema.parse({
      name: 'Research',
      slug: 'research-core',
      type: 'documents',
      code: 'R_D',
    });
    expect(result.code).toBe('R_D');
  });

  it('parses update schema without modifying absent fields', () => {
    const result = updateDepartmentSchema.parse({ slug: 'ops' });
    expect(result.slug).toBe('ops');
    expect(result.code).toBeUndefined();
  });

  it('validates department filter parentId and active flag', () => {
    const result = departmentFilterSchema.parse({
      isActive: true,
      parentId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    });
    expect(result.isActive).toBe(true);
  });
});
