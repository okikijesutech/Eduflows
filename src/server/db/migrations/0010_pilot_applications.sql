-- Phase C: Pilot onboarding applications (global intake queue before tenant provisioning)

CREATE TABLE IF NOT EXISTS pilot_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_name text NOT NULL,
  city_state text NOT NULL,
  desired_slug text NOT NULL,
  estimated_students integer NOT NULL,
  requested_tier text NOT NULL DEFAULT 'pro',
  contact_name text NOT NULL,
  contact_phone text NOT NULL,
  contact_email text,
  status text NOT NULL DEFAULT 'pending',
  provisioned_tenant_id uuid REFERENCES tenants(id) ON DELETE SET NULL,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pilot_applications_tier_check CHECK (requested_tier IN ('free', 'pro', 'enterprise')),
  CONSTRAINT pilot_applications_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'provisioned')),
  CONSTRAINT pilot_applications_students_check CHECK (estimated_students > 0)
);

CREATE INDEX IF NOT EXISTS pilot_applications_status_created_idx
  ON pilot_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS pilot_applications_slug_idx
  ON pilot_applications (LOWER(desired_slug));

REVOKE ALL ON pilot_applications FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    GRANT SELECT, INSERT ON pilot_applications TO app_user;
  END IF;
END
$$;
