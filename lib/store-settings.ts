import { supabase } from '@/lib/supabase'

/** Whether shoppers may log in (admin can close the store). */
export async function fetchStoreOpen(): Promise<boolean> {
  const { data, error } = await supabase
    .from('nsr_store_settings')
    .select('store_open')
    .eq('id', 1)
    .maybeSingle()

  if (error) throw error
  // Default open if settings row is missing (pre-migration).
  if (!data) return true
  return data.store_open !== false
}

export async function setStoreOpen(open: boolean): Promise<boolean> {
  const { data, error } = await supabase
    .from('nsr_store_settings')
    .upsert(
      { id: 1, store_open: open, updated_at: new Date().toISOString() },
      { onConflict: 'id' }
    )
    .select('store_open')
    .single()

  if (error) throw error
  return data.store_open !== false
}
