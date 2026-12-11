# Northstar Recycling Star Store

Redeem **stars** for branded apparel. Built like the SYK gift stores, with a per-user star wallet and an admin desk for users + orders.

## Stack

- Next.js 16 + Tailwind 4
- Shared Supabase project (`syk_ivs` / `mmyntylranudwezcnios`)
- Tables prefixed `nsr_*`

## Setup

1. Copy `.env.local` from a sibling store (or set `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
2. Apply migrations in order (already applied on shared project if you used the agent setup):
   - `migrations/01-nsr-schema.sql`
   - `migrations/02-nsr-catalog-seed.sql`
3. `npm install && npm run dev`

Regenerate catalog seed from the estimate workbook:

```bash
npm run seed:catalog
```

## Flows

- **Shopper:** `/` (email on roster) → `/products` → `/shipping` → `/review` → `/confirmation`
- **Admin:** login email `admin` → `/admin` (users/stars, orders, Excel export)

Shoppers can place **multiple orders** as long as they have remaining stars. Catalog defaults to **affordable only**.

Dollar `unit_cost` is stored for ops/export and never shown on the storefront.
