import { getSupabase } from '@/lib/supabase'
import { createDemoRepository } from './demo-repository'
import type { AdssRepository } from './repositories'
import { createSupabaseRepository } from './supabase-repository'

export function createRepository(): AdssRepository {
  const client = getSupabase()
  return client ? createSupabaseRepository(client) : createDemoRepository()
}
