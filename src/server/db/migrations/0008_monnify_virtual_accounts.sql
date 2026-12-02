-- Monnify virtual accounts & payment channel extension

ALTER TABLE fee_payments
  DROP CONSTRAINT IF EXISTS fee_payments_channel_check;

ALTER TABLE fee_payments
  ADD CONSTRAINT fee_payments_channel_check
  CHECK (channel IN ('paystack', 'monnify', 'bank_transfer', 'cash'));

CREATE TABLE IF NOT EXISTS student_virtual_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  account_reference text NOT NULL UNIQUE,
  account_number text NOT NULL,
  bank_name text NOT NULL,
  account_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, student_id)
);

ALTER TABLE student_virtual_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_virtual_accounts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON student_virtual_accounts;
CREATE POLICY tenant_isolation_policy ON student_virtual_accounts
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON student_virtual_accounts TO app_user;
