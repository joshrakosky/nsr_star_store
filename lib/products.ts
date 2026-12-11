// Catalog helpers for NSR products (stars on storefront; unit_cost stays backend-only).

import { supabase } from '@/lib/supabase'
import type { NsrProduct } from '@/types'

export function toNsrProduct(row: Record<string, unknown>): NsrProduct {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    sku: String(row.sku),
    category: String(row.category || 'Other'),
    gender: (row.gender as string | null) ?? null,
    brand: (row.brand as string | null) ?? null,
    deco: (row.deco as string | null) ?? null,
    star_cost: Number(row.star_cost) || 0,
    unit_cost: row.unit_cost as number | string,
    image_url: (row.image_url as string | null) ?? null,
    available_sizes: Array.isArray(row.available_sizes)
      ? (row.available_sizes as string[])
      : null,
    sort_order: Number(row.sort_order) || 0,
    active: row.active !== false,
    created_at: row.created_at ? String(row.created_at) : undefined,
  }
}

export async function fetchActiveProducts(): Promise<NsrProduct[]> {
  const { data, error } = await supabase
    .from('nsr_products')
    .select('*')
    .eq('active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  if (error) throw error
  return (data || []).map((row) => toNsrProduct(row as Record<string, unknown>))
}

export function productRequiresSize(product: NsrProduct): boolean {
  return Array.isArray(product.available_sizes) && product.available_sizes.length > 0
}

/** Unique categories present in the catalog (for the dropdown). */
export function categoriesInCatalog(products: NsrProduct[]): string[] {
  const set = new Set<string>()
  for (const p of products) {
    if (p.category?.trim()) set.add(p.category.trim())
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

export function formatStars(n: number): string {
  const rounded = Math.round(n)
  return rounded === 1 ? '1 Star' : `${rounded} Stars`
}

/** Parse size range strings like "XS-4XL" or "S-3XL" into discrete sizes when possible. */
export function expandSizeRange(raw: string | null | undefined): string[] {
  if (!raw) return []
  const s = raw.trim()
  if (!s) return []

  // Explicit lists / special sizes
  if (/one\s*size|osfa/i.test(s)) return ['One Size']
  if (/infant/i.test(s) || /newborn/i.test(s)) {
    return ['Newborn', '6M', '12M', '18M', '24M']
  }
  if (/youth/i.test(s)) {
    return ['YS', 'YM', 'YL', 'YXL']
  }

  // Common adult ladder
  const ladder = [
    'XXS',
    'XS',
    'S',
    'M',
    'L',
    'XL',
    '2XL',
    '3XL',
    '4XL',
    '5XL',
    '6XL',
    'LT',
    'XLT',
    '2XLT',
    '3XLT',
    '4XLT',
  ]

  // Normalize en-dash / weird spaces
  const cleaned = s.replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()

  // "XS-4XL + Tall Sizes" → expand main range; skip tall for v1 simplicity unless listed
  const rangeMatch = cleaned.match(/\b(XXS|XS|S|M|L|XL|2XL|3XL|4XL|5XL|6XL)\s*-\s*(XXS|XS|S|M|L|XL|2XL|3XL|4XL|5XL|6XL)\b/i)
  if (rangeMatch) {
    const start = rangeMatch[1].toUpperCase()
    const end = rangeMatch[2].toUpperCase()
    const i0 = ladder.indexOf(start)
    const i1 = ladder.indexOf(end)
    if (i0 >= 0 && i1 >= 0 && i1 >= i0) {
      return ladder.slice(i0, i1 + 1).filter((sz) => !sz.includes('T'))
    }
  }

  // Comma / slash separated
  if (/[,/]/.test(cleaned)) {
    return cleaned
      .split(/[,/]/)
      .map((x) => x.trim())
      .filter(Boolean)
  }

  return [cleaned]
}
