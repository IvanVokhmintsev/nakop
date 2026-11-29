// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
const getSupabase = vi.fn()
const isSupabaseConfigured = vi.fn()

vi.mock('@/lib/supabase', () => ({
  getSupabase: () => getSupabase(),
  isSupabaseConfigured: () => isSupabaseConfigured(),
}))

import { resolveCalendarFeed } from './calendar-feed'

const TOKEN = 'ab'.repeat(32)

beforeEach(() => {
  localStorage.clear()
  rpc.mockReset()
  getSupabase.mockReset()
  isSupabaseConfigured.mockReset()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://proj.supabase.co')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('resolveCalendarFeed', () => {
  it('returns demo reason when Supabase is not configured', async () => {
    isSupabaseConfigured.mockReturnValue(false)
    getSupabase.mockReturnValue(null)

    const result = await resolveCalendarFeed('user-1')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe('demo')
  })

  it('uses cached token without calling RPC', async () => {
    isSupabaseConfigured.mockReturnValue(true)
    getSupabase.mockReturnValue({ rpc })
    localStorage.setItem('adss-calendar-feed-token-v1:user-1', TOKEN)

    const result = await resolveCalendarFeed('user-1')
    expect(rpc).not.toHaveBeenCalled()
    expect(result).toEqual({
      ok: true,
      rotated: false,
      links: {
        token: TOKEN,
        httpsUrl: `https://proj.supabase.co/functions/v1/deadline-calendar-ics?token=${TOKEN}`,
        webcalUrl: `webcal://proj.supabase.co/functions/v1/deadline-calendar-ics?token=${TOKEN}`,
      },
    })
  })

  it('creates a token via ensure RPC and caches it', async () => {
    isSupabaseConfigured.mockReturnValue(true)
    getSupabase.mockReturnValue({ rpc })
    rpc.mockResolvedValue({ data: { created: true, token: TOKEN }, error: null })

    const result = await resolveCalendarFeed('user-1')
    expect(rpc).toHaveBeenCalledWith('ensure_calendar_feed_token')
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.links.webcalUrl).toContain('webcal://')
      expect(localStorage.getItem('adss-calendar-feed-token-v1:user-1')).toBe(TOKEN)
    }
  })

  it('rotates when ensure returns no plaintext token', async () => {
    isSupabaseConfigured.mockReturnValue(true)
    getSupabase.mockReturnValue({ rpc })
    rpc
      .mockResolvedValueOnce({ data: { created: false, token: null }, error: null })
      .mockResolvedValueOnce({ data: { created: true, token: TOKEN }, error: null })

    const result = await resolveCalendarFeed('user-1')
    expect(rpc).toHaveBeenNthCalledWith(1, 'ensure_calendar_feed_token')
    expect(rpc).toHaveBeenNthCalledWith(2, 'rotate_calendar_feed_token')
    expect(result.ok).toBe(true)
  })
})
