-- Add Admin as a roster role. Employee and Manager stay valid.

ALTER TABLE nsr_users DROP CONSTRAINT IF EXISTS nsr_users_role_check;

ALTER TABLE nsr_users
  ADD CONSTRAINT nsr_users_role_check
  CHECK (role IN ('employee', 'manager', 'admin'));
