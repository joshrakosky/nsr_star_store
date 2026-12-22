-- Northstar Recycling star store schema.
-- Same Supabase project as other stores; nsr_* names never touch syk_* / ra_* tables.

-- Catalog: shoppers see star_cost; unit_cost is for ops/export only.
CREATE TABLE IF NOT EXISTS nsr_products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  sku TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  gender TEXT,
  brand TEXT,
  deco TEXT,
  star_cost INTEGER NOT NULL CHECK (star_cost > 0),
  unit_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  image_url TEXT,
  available_sizes TEXT[],
  sort_order INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nsr_products_active ON nsr_products(active);
CREATE INDEX IF NOT EXISTS idx_nsr_products_category ON nsr_products(category);
CREATE INDEX IF NOT EXISTS idx_nsr_products_sort ON nsr_products(sort_order);

ALTER TABLE nsr_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_products are viewable by everyone" ON nsr_products;
CREATE POLICY "nsr_products are viewable by everyone"
  ON nsr_products FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_products are insertable" ON nsr_products;
CREATE POLICY "nsr_products are insertable"
  ON nsr_products FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_products are updatable" ON nsr_products;
CREATE POLICY "nsr_products are updatable"
  ON nsr_products FOR UPDATE USING (true) WITH CHECK (true);

-- Email roster + per-user star wallet (admin managed).
CREATE TABLE IF NOT EXISTS nsr_users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  star_balance INTEGER NOT NULL DEFAULT 0 CHECK (star_balance >= 0),
  -- Placeholder permissions until SSO role rules are finalized.
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('employee', 'manager', 'admin')),
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nsr_users_email ON nsr_users(email);
CREATE INDEX IF NOT EXISTS idx_nsr_users_active ON nsr_users(active);

ALTER TABLE nsr_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_users are viewable by everyone" ON nsr_users;
CREATE POLICY "nsr_users are viewable by everyone"
  ON nsr_users FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_users are insertable" ON nsr_users;
CREATE POLICY "nsr_users are insertable"
  ON nsr_users FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_users are updatable" ON nsr_users;
CREATE POLICY "nsr_users are updatable"
  ON nsr_users FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_users are deletable" ON nsr_users;
CREATE POLICY "nsr_users are deletable"
  ON nsr_users FOR DELETE USING (true);

-- Multi-line orders; multi-order per email allowed (spend-down wallet).
CREATE TABLE IF NOT EXISTS nsr_orders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_number TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  user_id UUID REFERENCES nsr_users(id) ON DELETE SET NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  shipping_name TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  shipping_address2 TEXT,
  shipping_city TEXT NOT NULL,
  shipping_state TEXT,
  shipping_zip TEXT NOT NULL,
  shipping_country TEXT NOT NULL DEFAULT 'USA',
  shipping_phone TEXT NOT NULL,
  shipping_email TEXT NOT NULL,
  address_type TEXT NOT NULL CHECK (address_type IN ('home', 'business')),
  vat_eori TEXT,
  stars_spent INTEGER NOT NULL CHECK (stars_spent > 0),
  status TEXT NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Fulfillment', 'Delivered', 'Cancelled')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nsr_orders_order_number ON nsr_orders(order_number);
CREATE INDEX IF NOT EXISTS idx_nsr_orders_email ON nsr_orders(email);
CREATE INDEX IF NOT EXISTS idx_nsr_orders_status ON nsr_orders(status);
CREATE INDEX IF NOT EXISTS idx_nsr_orders_created_at ON nsr_orders(created_at);

ALTER TABLE nsr_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_orders are insertable" ON nsr_orders;
CREATE POLICY "nsr_orders are insertable"
  ON nsr_orders FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_orders are viewable by everyone" ON nsr_orders;
CREATE POLICY "nsr_orders are viewable by everyone"
  ON nsr_orders FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_orders are updatable" ON nsr_orders;
CREATE POLICY "nsr_orders are updatable"
  ON nsr_orders FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_orders are deletable" ON nsr_orders;
CREATE POLICY "nsr_orders are deletable"
  ON nsr_orders FOR DELETE USING (true);

CREATE TABLE IF NOT EXISTS nsr_order_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES nsr_orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES nsr_products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  sku TEXT NOT NULL,
  size TEXT,
  unit_stars INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_stars INTEGER NOT NULL,
  -- Dollar fields for admin export / cost tracking (hidden on storefront).
  unit_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  line_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nsr_order_items_order_id ON nsr_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_nsr_order_items_sku ON nsr_order_items(sku);

ALTER TABLE nsr_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_order_items are insertable" ON nsr_order_items;
CREATE POLICY "nsr_order_items are insertable"
  ON nsr_order_items FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "nsr_order_items are viewable by everyone" ON nsr_order_items;
CREATE POLICY "nsr_order_items are viewable by everyone"
  ON nsr_order_items FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_order_items are deletable" ON nsr_order_items;
CREATE POLICY "nsr_order_items are deletable"
  ON nsr_order_items FOR DELETE USING (true);

-- Audit trail for star balance changes.
CREATE TABLE IF NOT EXISTS nsr_star_ledger (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES nsr_users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('admin_adjust', 'order', 'order_cancel')),
  order_id UUID REFERENCES nsr_orders(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_nsr_star_ledger_user_id ON nsr_star_ledger(user_id);
CREATE INDEX IF NOT EXISTS idx_nsr_star_ledger_created_at ON nsr_star_ledger(created_at);

ALTER TABLE nsr_star_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nsr_star_ledger is viewable" ON nsr_star_ledger;
CREATE POLICY "nsr_star_ledger is viewable"
  ON nsr_star_ledger FOR SELECT USING (true);

DROP POLICY IF EXISTS "nsr_star_ledger is insertable" ON nsr_star_ledger;
CREATE POLICY "nsr_star_ledger is insertable"
  ON nsr_star_ledger FOR INSERT WITH CHECK (true);
