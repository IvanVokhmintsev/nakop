import { describe, expect, it } from 'vitest'
import { horizonDates, moscowDateString } from './scheduling'

describe('Moscow calendar', () => {
  it('switches the date at midnight in Moscow, independent of the local time zone', () => {
    expect(moscowDateString(new Date('2025-12-31T20:59:59Z'))).toBe('2025-12-31')
    expect(moscowDateString(new Date('2025-12-31T21:00:00Z'))).toBe('2026-01-01')
  })

  it('enumerates exactly seven calendar days across month and year boundaries', () => {
    expect(horizonDates('2025-12-29')).toEqual([
      '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04',
    ])
  })
})
