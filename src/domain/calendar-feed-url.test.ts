import { describe, expect, it } from 'vitest'
import { buildCalendarFeedUrls, isCalendarFeedToken } from './calendar-feed-url'

describe('buildCalendarFeedUrls', () => {
  it('builds https and webcal subscription URLs', () => {
    const token = 'a'.repeat(64)
    const urls = buildCalendarFeedUrls('https://abc.supabase.co/', token)
    expect(urls.httpsUrl).toBe(
      `https://abc.supabase.co/functions/v1/deadline-calendar-ics?token=${token}`,
    )
    expect(urls.webcalUrl).toBe(
      `webcal://abc.supabase.co/functions/v1/deadline-calendar-ics?token=${token}`,
    )
  })
})

describe('isCalendarFeedToken', () => {
  it('accepts 64-char hex tokens only', () => {
    expect(isCalendarFeedToken('a'.repeat(64))).toBe(true)
    expect(isCalendarFeedToken('A'.repeat(64))).toBe(true)
    expect(isCalendarFeedToken('g'.repeat(64))).toBe(false)
    expect(isCalendarFeedToken('a'.repeat(63))).toBe(false)
  })
})
