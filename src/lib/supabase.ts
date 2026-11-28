/**
 * Zone A: wire Supabase client here.
 * Never import or embed service_role key.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export function isSupabaseConfigured(): boolean {
  return Boolean(url && key && import.meta.env.VITE_FORCE_DEMO !== 'true')
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null
  return createClient(url!, key!)
}
