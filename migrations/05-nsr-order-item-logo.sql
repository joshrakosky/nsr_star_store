-- Logo choice per order line (Northstar / FTF / WTS).
-- Placeholder labels until final logo art is provided.

ALTER TABLE nsr_order_items
  ADD COLUMN IF NOT EXISTS logo TEXT;
