// Client-only session helpers for the NSR star store flow.
// Keys: email gate → cart → shipping → order number (+ cached star balance).

import type { CartLine, ShippingInfo } from '@/types'

const EMAIL_KEY = 'userEmail'
const NAME_KEY = 'userName'
const CART_KEY = 'cart'
const SHIPPING_KEY = 'shipping'
const ORDER_KEY = 'orderNumber'
const BALANCE_KEY = 'starBalance'
const ROLE_KEY = 'userRole'
const ADMIN_KEY = 'adminAuth'

export function getUserEmail(): string | null {
  if (typeof window === 'undefined') return null
  const email = sessionStorage.getItem(EMAIL_KEY)
  return email && email.trim() ? email.trim().toLowerCase() : null
}

export function setUserEmail(email: string): void {
  sessionStorage.setItem(EMAIL_KEY, email.trim().toLowerCase())
}

/** Display name for the welcome header (email stays for orders/admin). */
export function getUserName(): string | null {
  if (typeof window === 'undefined') return null
  const name = sessionStorage.getItem(NAME_KEY)
  return name && name.trim() ? name.trim() : null
}

export function setUserName(name: string | null | undefined): void {
  if (!name || !name.trim()) {
    sessionStorage.removeItem(NAME_KEY)
    return
  }
  sessionStorage.setItem(NAME_KEY, name.trim())
}

/** Stable cart line key so size variants do not collide. */
export function cartLineKey(line: Pick<CartLine, 'productId' | 'size' | 'logo'>): string {
  return [line.productId, line.size || '', line.logo || ''].join('|')
}

export function getCart(): CartLine[] {
  if (typeof window === 'undefined') return []
  const raw = sessionStorage.getItem(CART_KEY)
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((row): row is CartLine => {
      return (
        !!row &&
        typeof row === 'object' &&
        typeof (row as CartLine).productId === 'string' &&
        typeof (row as CartLine).sku === 'string' &&
        typeof (row as CartLine).name === 'string' &&
        typeof (row as CartLine).unitStars === 'number' &&
        typeof (row as CartLine).qty === 'number' &&
        (row as CartLine).qty > 0 &&
        typeof (row as CartLine).logo === 'string' &&
        Boolean((row as CartLine).logo)
      )
    })
  } catch {
    return []
  }
}

export function setCart(cart: CartLine[]): void {
  sessionStorage.setItem(CART_KEY, JSON.stringify(cart))
}

export function cartItemCount(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + line.qty, 0)
}

/** Total stars in the cart (integer). */
export function cartStarTotal(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + line.unitStars * line.qty, 0)
}

export function getShipping(): ShippingInfo | null {
  if (typeof window === 'undefined') return null
  const raw = sessionStorage.getItem(SHIPPING_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as ShippingInfo
  } catch {
    return null
  }
}

export function setShipping(shipping: ShippingInfo): void {
  sessionStorage.setItem(SHIPPING_KEY, JSON.stringify(shipping))
}

export function getOrderNumber(): string | null {
  if (typeof window === 'undefined') return null
  return sessionStorage.getItem(ORDER_KEY)
}

export function setOrderNumber(orderNumber: string): void {
  sessionStorage.setItem(ORDER_KEY, orderNumber)
}

export function getCachedStarBalance(): number | null {
  if (typeof window === 'undefined') return null
  const raw = sessionStorage.getItem(BALANCE_KEY)
  if (raw == null || raw === '') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function setCachedStarBalance(balance: number): void {
  sessionStorage.setItem(BALANCE_KEY, String(balance))
}

/** Roster role from login / SSO. Admin and Manager may open admin; Employee may not. */
export function getUserRole(): 'employee' | 'manager' | 'admin' | null {
  if (typeof window === 'undefined') return null
  const role = sessionStorage.getItem(ROLE_KEY)
  return role === 'admin' || role === 'manager' || role === 'employee' ? role : null
}

export function setUserRole(role: string | null | undefined): void {
  if (role === 'admin' || role === 'manager' || role === 'employee') {
    sessionStorage.setItem(ROLE_KEY, role)
    return
  }
  sessionStorage.removeItem(ROLE_KEY)
}

export function isAdminSession(): boolean {
  if (typeof window === 'undefined') return false
  return sessionStorage.getItem(ADMIN_KEY) === 'true'
}

export function setAdminSession(on: boolean): void {
  if (on) sessionStorage.setItem(ADMIN_KEY, 'true')
  else sessionStorage.removeItem(ADMIN_KEY)
}

/** Clear shopper cart + shipping after a successful submit (keep email). */
export function clearCheckoutSession(): void {
  sessionStorage.removeItem(CART_KEY)
  sessionStorage.removeItem(SHIPPING_KEY)
}

export function clearFullSession(): void {
  sessionStorage.removeItem(EMAIL_KEY)
  sessionStorage.removeItem(NAME_KEY)
  sessionStorage.removeItem(CART_KEY)
  sessionStorage.removeItem(SHIPPING_KEY)
  sessionStorage.removeItem(ORDER_KEY)
  sessionStorage.removeItem(BALANCE_KEY)
  sessionStorage.removeItem(ROLE_KEY)
  sessionStorage.removeItem(ADMIN_KEY)
}
