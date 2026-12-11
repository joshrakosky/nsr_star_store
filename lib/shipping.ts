// Shipping helpers for NSR star store orders (USA-first; keep SYK shape).

export const DEFAULT_SHIPPING_COUNTRY = 'USA'

export const SHIPPING_COUNTRIES = ['USA', 'Canada'] as const

export type ShippingCountry = (typeof SHIPPING_COUNTRIES)[number]

export function postalLabelForCountry(country: string): string {
  switch (country) {
    case 'USA':
      return 'ZIP'
    case 'Canada':
      return 'Postal code'
    default:
      return 'Postal code'
  }
}

export function stateRequiredForCountry(country: string): boolean {
  return country === 'USA' || country === 'Canada'
}

export function stateLabelForCountry(country: string): string {
  if (country === 'USA') return 'State'
  if (country === 'Canada') return 'Province'
  return 'State / Province (if applicable)'
}
