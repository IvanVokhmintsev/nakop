import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
let client: SupabaseClient | undefined

function isPublicKey(value: string): boolean {
  if (/^sb_publishable_[\w-]+$/.test(value)) return true
  const parts = value.split('.')
  if (parts.length !== 3 || parts.some((part) => !/^[\w-]+$/.test(part))) return false
  try {
    const payload: unknown = JSON.parse(atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/')))
    return typeof payload === 'object' && payload !== null && 'role' in payload && payload.role === 'anon'
  } catch {
    return false
  }
}

export function isSupabaseConfigured(): boolean {
  if (import.meta.env.VITE_FORCE_DEMO === 'true' || !url || !key) return false
  // The repository's sample values should open the demo when copied verbatim.
  if (url === 'https://YOUR_PROJECT.supabase.co' && key === 'your-anon-or-publishable-key') return false
  return true
}

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null
  if (!key || !isPublicKey(key)) {
    throw new Error('Для Supabase укажите публичный ключ publishable или anon')
  }
  return (client ??= createClient(url!, key))
}
