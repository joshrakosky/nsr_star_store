// Types for Northstar Recycling star store (multi-order star wallet).

/** One line in the session cart (size variants are separate lines). */
export interface CartLine {
  productId: string
  name: string
  sku: string
  imageUrl: string
  size?: string
  /** Logo imprint choice for this line. */
  logo: string
  /** Star cost per unit (what the shopper sees). */
  unitStars: number
  qty: number
}

export type AddressType = 'home' | 'business'

export type OrderStatus = 'Pending' | 'Fulfillment' | 'Delivered' | 'Cancelled'

/** User-entered fields on /shipping (sessionStorage). */
export interface ShippingInfo {
  firstName: string
  lastName: string
  email: string
  phone: string
  address: string
  address2: string
  city: string
  state: string
  zip: string
  country: string
  addressType: AddressType
  vatEori: string
}

/** Row in nsr_products. */
export interface NsrProduct {
  id: string
  name: string
  description?: string | null
  sku: string
  category: string
  gender?: string | null
  brand?: string | null
  deco?: string | null
  star_cost: number
  /** Dollar cost for ops/export only — never shown on storefront. */
  unit_cost: number | string
  image_url?: string | null
  available_sizes?: string[] | null
  sort_order: number
  active: boolean
  created_at?: string
}

/** Roster roles. Admin opens the admin panel; Employee and Manager shop. */
export type NsrUserRole = 'employee' | 'manager' | 'admin'

/** Row in nsr_users (email roster + star wallet). */
export interface NsrUser {
  id: string
  email: string
  name: string | null
  star_balance: number
  role: NsrUserRole
  active: boolean
  created_at: string
  updated_at?: string
}

/** Row in nsr_orders. */
export interface Order {
  id: string
  order_number: string
  email: string
  user_id?: string | null
  first_name: string
  last_name: string
  shipping_name: string
  shipping_address: string
  shipping_address2?: string | null
  shipping_city: string
  shipping_state?: string | null
  shipping_zip: string
  shipping_country: string
  shipping_phone: string
  shipping_email: string
  address_type: AddressType
  vat_eori?: string | null
  stars_spent: number
  status: OrderStatus
  created_at: string
}

/** Row in nsr_order_items. */
export interface OrderItem {
  id: string
  order_id: string
  product_id?: string | null
  product_name: string
  sku: string
  size?: string | null
  logo?: string | null
  unit_stars: number
  quantity: number
  line_stars: number
  unit_cost: number | string
  line_cost: number | string
  created_at: string
}

export interface OrderWithItems extends Order {
  items: OrderItem[]
}

export type StarLedgerReason = 'admin_adjust' | 'order' | 'order_cancel'

export interface StarLedgerEntry {
  id: string
  user_id: string
  delta: number
  reason: StarLedgerReason
  order_id?: string | null
  note?: string | null
  created_at: string
}
