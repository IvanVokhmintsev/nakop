import { describe, expect, it } from 'vitest'
import { academicYearOptions, currentAcademicYear, isAcademicYear, requireAcademicYear } from './academic-year'

describe('academic year', () => {
  it('accepts only YYYY/YYYY+1 pairs', () => {
    expect(isAcademicYear('2025/2026')).toBe(true)
    expect(isAcademicYear('2025-2026')).toBe(false)
    expect(isAcademicYear('2025/2027')).toBe(false)
    expect(() => requireAcademicYear('2025/2026')).not.toThrow()
    expect(() => requireAcademicYear('вручную')).toThrow(/учебный год/i)
  })

  it('builds a selectable range around the current year', () => {
    expect(currentAcademicYear(new Date('2026-03-01T00:00:00Z'))).toBe('2025/2026')
    expect(currentAcademicYear(new Date('2026-09-01T00:00:00Z'))).toBe('2026/2027')
    expect(academicYearOptions(new Date('2026-03-01T00:00:00Z'), 1, 1)).toEqual([
      '2024/2025',
      '2025/2026',
      '2026/2027',
    ])
  })
})
