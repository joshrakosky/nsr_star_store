// Roster / star-wallet helpers against nsr_users.

import { supabase } from '@/lib/supabase'
import type { NsrUser, NsrUserRole } from '@/types'

/** Starting wallet for a first-time SSO shopper. Raise later without a schema change. */
export const DEFAULT_SSO_STARS = 5

export const USER_ROLES: NsrUserRole[] = ['employee', 'manager', 'admin']

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function isNsrUserRole(value: unknown): value is NsrUserRole {
  return value === 'employee' || value === 'manager' || value === 'admin'
}

/** Dropdown label for a roster role. */
export function roleLabel(role: NsrUserRole): string {
  if (role === 'admin') return 'Admin'
  if (role === 'manager') return 'Manager'
  return 'Employee'
}

/** Admin and Manager can open the admin panel. Employee stays shopper-only. */
export function roleCanAccessAdmin(role: NsrUserRole | null | undefined): boolean {
  return role === 'admin' || role === 'manager'
}

export function toNsrUser(row: Record<string, unknown>): NsrUser {
  return {
    id: String(row.id),
    email: String(row.email).toLowerCase(),
    name: (row.name as string | null) ?? null,
    star_balance: Number(row.star_balance) || 0,
    role: isNsrUserRole(row.role) ? row.role : 'employee',
    active: row.active !== false,
    created_at: String(row.created_at || ''),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  }
}

/**
 * First SSO visit: create the roster row if missing.
 * Existing users keep their balance and role. Call only after SSO has verified the email.
 */
export async function ensureSsoRosterUser(email: string, name?: string | null): Promise<NsrUser> {
  const normalized = normalizeEmail(email)
  const { data: existing, error: findErr } = await supabase
    .from('nsr_users')
    .select('*')
    .eq('email', normalized)
    .maybeSingle()
  if (findErr) throw findErr
  if (existing) return toNsrUser(existing as Record<string, unknown>)

  const displayName = name?.trim() || null
  const { data: created, error } = await supabase
    .from('nsr_users')
    .insert({
      email: normalized,
      name: displayName,
      star_balance: DEFAULT_SSO_STARS,
      role: 'employee',
      active: true,
    })
    .select()
    .single()
  if (error) throw error

  await supabase.from('nsr_star_ledger').insert({
    user_id: created.id,
    delta: DEFAULT_SSO_STARS,
    reason: 'admin_adjust',
    note: 'SSO first login',
  })

  return toNsrUser(created as Record<string, unknown>)
}

/** Lookup an active roster user by email (login gate). */
export async function fetchActiveUserByEmail(email: string): Promise<NsrUser | null> {
  const normalized = normalizeEmail(email)
  const { data, error } = await supabase
    .from('nsr_users')
    .select('*')
    .eq('email', normalized)
    .eq('active', true)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return toNsrUser(data as Record<string, unknown>)
}
