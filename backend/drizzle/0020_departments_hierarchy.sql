-- Departments hierarchy and integrity enhancements
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "parent_id" uuid;
ALTER TABLE "departments" ADD COLUMN IF NOT EXISTS "code" text;

-- Add foreign key constraint (with error suppression if exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'departments_parent_id_fkey'
  ) THEN
    ALTER TABLE "departments"
      ADD CONSTRAINT "departments_parent_id_fkey"
      FOREIGN KEY ("parent_id") REFERENCES "departments" ("id") ON DELETE SET NULL;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "departments_tenant_slug_unique" ON "departments" ("tenant_id", "slug");
CREATE UNIQUE INDEX IF NOT EXISTS "departments_tenant_code_unique" ON "departments" ("tenant_id", "code");
CREATE INDEX IF NOT EXISTS "departments_tenant_id_idx" ON "departments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "departments_parent_id_idx" ON "departments" ("parent_id");
CREATE INDEX IF NOT EXISTS "departments_is_active_idx" ON "departments" ("is_active");
