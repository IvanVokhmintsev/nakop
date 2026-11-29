import { buildCalendarFeedUrls, isCalendarFeedToken } from '@/domain/calendar-feed-url'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'

const STORAGE_PREFIX = 'adss-calendar-feed-token-v1:'

export interface CalendarFeedLinks {
  token: string
  httpsUrl: string
  webcalUrl: string
}

export type CalendarFeedResult =
  | { ok: true; links: CalendarFeedLinks; rotated: boolean }
  | { ok: false; reason: 'demo' | 'error'; message: string }

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`
}

function readCachedToken(userId: string): string | null {
  try {
    const value = localStorage.getItem(storageKey(userId))
    return value && isCalendarFeedToken(value) ? value.toLowerCase() : null
  } catch {
    return null
  }
}

function writeCachedToken(userId: string, token: string): void {
  try {
    localStorage.setItem(storageKey(userId), token.toLowerCase())
  } catch {
    // private mode / quota — URL still shown once from RPC result
  }
}

function clearCachedToken(userId: string): void {
  try {
    localStorage.removeItem(storageKey(userId))
  } catch {
    // ignore
  }
}

function linksFromToken(token: string): CalendarFeedLinks {
  const client = getSupabase()
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  if (!client || !url) {
    throw new Error('Supabase не настроен')
  }
  return { token, ...buildCalendarFeedUrls(url, token) }
}

/**
 * Resolve a personal calendar subscription URL.
 * Demo mode has no Edge Function host — returns ok:false.
 * Plaintext token is cached in localStorage; DB stores only the hash.
 */
export async function resolveCalendarFeed(
  userId: string,
  options: { rotate?: boolean } = {},
): Promise<CalendarFeedResult> {
  if (!isSupabaseConfigured() || !getSupabase()) {
    return {
      ok: false,
      reason: 'demo',
      message:
        'Живая подписка доступна при подключении Supabase. В демо можно скачать снимок .ics.',
    }
  }

  const client = getSupabase()!
  const cached = options.rotate ? null : readCachedToken(userId)

  if (cached) {
    return { ok: true, links: linksFromToken(cached), rotated: false }
  }

  try {
    const rpcName = options.rotate ? 'rotate_calendar_feed_token' : 'ensure_calendar_feed_token'
    const { data, error } = await client.rpc(rpcName)
    if (error) {
      return { ok: false, reason: 'error', message: error.message }
    }

    const payload = data as { created?: boolean; token?: string | null } | null
    const token = typeof payload?.token === 'string' ? payload.token : null

    if (token && isCalendarFeedToken(token)) {
      writeCachedToken(userId, token)
      return { ok: true, links: linksFromToken(token), rotated: Boolean(options.rotate || payload?.created) }
    }

    // Token exists server-side but plaintext is not in this browser — must rotate.
    if (!options.rotate) {
      clearCachedToken(userId)
      return resolveCalendarFeed(userId, { rotate: true })
    }

    return {
      ok: false,
      reason: 'error',
      message: 'Не удалось получить ссылку подписки. Попробуйте ещё раз.',
    }
  } catch (err) {
    return {
      ok: false,
      reason: 'error',
      message: err instanceof Error ? err.message : 'Не удалось получить ссылку подписки',
    }
  }
}
