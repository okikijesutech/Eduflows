-- Phase 6: Admissions (configurable admission_no format, applications, atomic enrollment)

ALTER TABLE school_branding
  ADD COLUMN IF NOT EXISTS admission_no_prefix text NOT NULL DEFAULT 'ADM',
  ADD COLUMN IF NOT EXISTS admission_no_format text NOT NULL DEFAULT '{PREFIX}/{YYYY}/{SEQ:4}',
  ADD COLUMN IF NOT EXISTS admission_next_seq integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS admission_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  first_name text NOT NULL,
  last_name text NOT NULL,
  gender text CHECK (gender IN ('M', 'F')),
  target_class_name text NOT NULL,
  guardian_name text NOT NULL,
  guardian_phone text NOT NULL,
  relationship text NOT NULL DEFAULT 'guardian' CHECK (relationship IN ('mother', 'father', 'guardian')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'shortlisted', 'admitted', 'rejected', 'enrolled')),
  converted_student_id uuid REFERENCES students(id) ON DELETE SET NULL,
  reviewed_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE admission_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_applications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON admission_applications;
CREATE POLICY tenant_isolation_policy ON admission_applications
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON admission_applications TO app_user;
