-- Phase 4: Results (school branding, subject scores, term result publications)

CREATE TABLE IF NOT EXISTS school_branding (
  tenant_id uuid PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  motto text,
  address text,
  logo_data_url text,
  stamp_data_url text,
  grading_scale text NOT NULL DEFAULT 'waec' CHECK (grading_scale IN ('waec', 'af')),
  ca_max_score integer NOT NULL DEFAULT 40 CHECK (ca_max_score BETWEEN 0 AND 100),
  exam_max_score integer NOT NULL DEFAULT 60 CHECK (exam_max_score BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ca_max_score + exam_max_score = 100)
);

CREATE TABLE IF NOT EXISTS subject_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  class_arm_id uuid NOT NULL REFERENCES class_arms(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  ca_score integer NOT NULL DEFAULT 0 CHECK (ca_score >= 0 AND ca_score <= 100),
  exam_score integer NOT NULL DEFAULT 0 CHECK (exam_score >= 0 AND exam_score <= 100),
  total_score integer NOT NULL DEFAULT 0 CHECK (total_score >= 0 AND total_score <= 100),
  grade text NOT NULL,
  remark text NOT NULL,
  entered_by text REFERENCES "user"(id) ON DELETE SET NULL,
  client_mutation_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, term_id, subject_id, student_id)
);

CREATE TABLE IF NOT EXISTS term_result_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  term_id uuid NOT NULL REFERENCES terms(id) ON DELETE CASCADE,
  class_arm_id uuid NOT NULL REFERENCES class_arms(id) ON DELETE CASCADE,
  published_by text REFERENCES "user"(id) ON DELETE SET NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, term_id, class_arm_id)
);

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'school_branding',
    'subject_scores',
    'term_result_publications'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      tbl
    );
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO app_user', tbl);
  END LOOP;
END
$$;
