CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_lower_idx
  ON tenants (LOWER(slug));

CREATE INDEX IF NOT EXISTS tenants_active_name_idx
  ON tenants (LOWER(name))
  WHERE status = 'active';
