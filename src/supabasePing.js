import { supabase } from './supabaseClient'

export async function pingSupabase(table = 'incident_reports') {
  if (!supabase) return false
  const { error } = await supabase.from(table).select('id').limit(1)
  if (error) {
    console.warn('Supabase ping failed:', error.message)
    return false
  }
  return true
}
