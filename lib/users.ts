// Roster / star-wallet helpers against nsr_users.

import { supabase } from '@/lib/supabase'
import type { NsrUser } from '@/types'

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function toNsrUser(row: Record<string, unknown>): NsrUser {
  return {
    id: String(row.id),
    email: String(row.email).toLowerCase(),
    name: (row.name as string | null) ?? null,
    star_balance: Number(row.star_balance) || 0,
    active: row.active !== false,
    created_at: String(row.created_at || ''),
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  }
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
