-- Phase 7: AI Layer (confirmed Nigerian curriculum schemes, RLS-scoped lesson notes & edit signals)

CREATE TABLE IF NOT EXISTS curriculum_schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_level text NOT NULL,
  subject text NOT NULL,
  term_name text NOT NULL CHECK (term_name IN ('First Term', 'Second Term', 'Third Term')),
  week_number integer NOT NULL CHECK (week_number BETWEEN 1 AND 14),
  topic text NOT NULL,
  objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  exam_alignment text NOT NULL DEFAULT 'BECE' CHECK (exam_alignment IN ('WAEC', 'NECO', 'JAMB', 'BECE', 'NERDC')),
  is_confirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_level, subject, term_name, week_number)
);

GRANT SELECT ON curriculum_schemes TO app_user;

CREATE TABLE IF NOT EXISTS lesson_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  scheme_id uuid NOT NULL REFERENCES curriculum_schemes(id) ON DELETE RESTRICT,
  author_user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title text NOT NULL,
  generated_content text NOT NULL,
  edited_content text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'approved', 'revision_requested')),
  reviewer_user_id text REFERENCES "user"(id) ON DELETE SET NULL,
  review_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lesson_note_edit_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  lesson_note_id uuid NOT NULL REFERENCES lesson_notes(id) ON DELETE CASCADE,
  scheme_id uuid NOT NULL REFERENCES curriculum_schemes(id) ON DELETE CASCADE,
  teacher_user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  edit_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['lesson_notes', 'lesson_note_edit_signals']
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
