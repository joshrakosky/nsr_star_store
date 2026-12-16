-- Store open/closed flag for admin gatekeeping.
-- Single-row settings table (id = 1).

CREATE TABLE IF NOT EXISTS nsr_store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_open BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

INSERT INTO nsr_store_settings (id, store_open)
VALUES (1, TRUE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE nsr_store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_store_settings are viewable" ON nsr_store_settings;
CREATE POLICY "nsr_store_settings are viewable"
  ON nsr_store_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_store_settings are updatable" ON nsr_store_settings;
CREATE POLICY "nsr_store_settings are updatable"
  ON nsr_store_settings FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_store_settings are insertable" ON nsr_store_settings;
CREATE POLICY "nsr_store_settings are insertable"
  ON nsr_store_settings FOR INSERT WITH CHECK (true);
