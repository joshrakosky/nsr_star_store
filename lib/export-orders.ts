// Excel row builders for admin order export (includes unit_cost for ops).

import type { Order, OrderItem } from '@/types'

export function buildOrderDetailRows(
  orders: Order[],
  itemsByOrderId: Map<string, OrderItem[]>
): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = []
  for (const order of orders) {
    const items = itemsByOrderId.get(order.id) || []
    if (items.length === 0) {
      rows.push({
        'Order Number': order.order_number,
        Status: order.status,
        Email: order.email,
        'First Name': order.first_name,
        'Last Name': order.last_name,
        'Stars Spent': order.stars_spent,
        'Ship Address': order.shipping_address,
        'Ship City': order.shipping_city,
        'Ship State': order.shipping_state || '',
        'Ship ZIP': order.shipping_zip,
        'Ship Country': order.shipping_country,
        'Created At': order.created_at,
        SKU: '',
        Product: '',
        Size: '',
        Logo: '',
        Qty: '',
        'Unit Stars': '',
        'Line Stars': '',
        'Unit Cost': '',
        'Line Cost': '',
      })
      continue
    }
    for (const item of items) {
      rows.push({
        'Order Number': order.order_number,
        Status: order.status,
        Email: order.email,
        'First Name': order.first_name,
        'Last Name': order.last_name,
        'Stars Spent': order.stars_spent,
        'Ship Address': order.shipping_address,
        'Ship City': order.shipping_city,
        'Ship State': order.shipping_state || '',
        'Ship ZIP': order.shipping_zip,
        'Ship Country': order.shipping_country,
        'Created At': order.created_at,
        SKU: item.sku,
        Product: item.product_name,
        Size: item.size || '',
        Logo: item.logo || '',
        Qty: item.quantity,
        'Unit Stars': item.unit_stars,
        'Line Stars': item.line_stars,
        'Unit Cost': Number(item.unit_cost),
        'Line Cost': Number(item.line_cost),
      })
    }
  }
  return rows
}

/** Product sales / usage totals. Quantity only — no price columns. */
export function buildProductCountRows(
  items: OrderItem[]
): Record<string, string | number>[] {
  const map = new Map<string, { sku: string; name: string; size: string; qty: number }>()
  for (const item of items) {
    const key = `${item.sku}|${item.size || ''}`
    const prev = map.get(key) || {
      sku: item.sku,
      name: item.product_name,
      size: item.size || '',
      qty: 0,
    }
    prev.qty += item.quantity
    map.set(key, prev)
  }
  return Array.from(map.values())
    .sort((a, b) => a.sku.localeCompare(b.sku) || a.size.localeCompare(b.size))
    .map((r) => ({
      SKU: r.sku,
      Product: r.name,
      Size: r.size,
      Quantity: r.qty,
    }))
}
