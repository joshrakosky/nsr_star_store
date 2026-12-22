-- Roster role for admin permissions. Placeholders until SSO roles are finalized.
-- Existing rows default to employee.

ALTER TABLE nsr_users
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'employee';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'nsr_users_role_check'
      AND conrelid = 'public.nsr_users'::regclass
  ) THEN
    ALTER TABLE nsr_users
      ADD CONSTRAINT nsr_users_role_check
      CHECK (role IN ('employee', 'manager'));
  END IF;
END $$;
