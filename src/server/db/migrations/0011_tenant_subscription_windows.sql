-- Phase D: Two-layer subscription windows, quota overrides, and module toggles

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS grace_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS student_quota_override integer,
  ADD COLUMN IF NOT EXISTS enabled_modules jsonb;
