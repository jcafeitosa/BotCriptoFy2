-- Create department_members table
CREATE TABLE IF NOT EXISTS "department_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "department_id" uuid NOT NULL,
  "user_id" text NOT NULL,
  "role" text NOT NULL,
  "is_active" boolean DEFAULT true,
  "assigned_at" timestamp DEFAULT now() NOT NULL,
  "assigned_by" text,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  CONSTRAINT "department_members_department_id_fkey"
    FOREIGN KEY ("department_id") REFERENCES "departments" ("id") ON DELETE CASCADE,
  CONSTRAINT "department_members_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE,
  CONSTRAINT "department_members_assigned_by_fkey"
    FOREIGN KEY ("assigned_by") REFERENCES "users" ("id")
);

-- Create unique constraint: user can only have one role per department
CREATE UNIQUE INDEX IF NOT EXISTS "department_members_department_id_user_id_unique"
  ON "department_members" ("department_id", "user_id");

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS "department_members_department_id_idx"
  ON "department_members" ("department_id");

CREATE INDEX IF NOT EXISTS "department_members_user_id_idx"
  ON "department_members" ("user_id");

CREATE INDEX IF NOT EXISTS "department_members_is_active_idx"
  ON "department_members" ("is_active");
