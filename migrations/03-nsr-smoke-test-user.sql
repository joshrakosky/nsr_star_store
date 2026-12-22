-- Optional local/dev roster users for smoke testing.
INSERT INTO nsr_users (email, name, star_balance, active)
VALUES
  ('josh.rakosky@proforma.com', 'Josh Rakosky', 10, TRUE),
  ('josh.rakosky@gmail.com', 'Josh Rakosky', 10, TRUE),
  ('melissa.temple@proforma.com', 'Melissa Temple', 10, TRUE),
  ('tracy.webb@proforma.com', 'Tracy Webb', 10, TRUE),
  ('broath@nsrecycle.com', 'Brianna Roath', 10, TRUE),
  ('rkolb@nsrecycle.com', 'Ryan Kolb', 10, TRUE),
  ('kcurtis@nsrecycle.com', 'Kody Curtis', 10, TRUE)
ON CONFLICT (email) DO UPDATE SET
  name = EXCLUDED.name,
  active = TRUE,
  updated_at = NOW();
