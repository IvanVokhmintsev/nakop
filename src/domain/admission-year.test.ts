import { describe, expect, it } from 'vitest'
import {
  admissionYearOptions,
  isAdmissionYear,
  requireAdmissionYear,
  requireSpecialtyName,
} from './admission-year'

describe('admission-year', () => {
  it('accepts calendar years in range', () => {
    expect(isAdmissionYear(2024)).toBe(true)
    expect(isAdmissionYear(1989)).toBe(false)
    expect(isAdmissionYear(2024.5)).toBe(false)
    expect(requireAdmissionYear(2020)).toBe(2020)
    expect(() => requireAdmissionYear(10)).toThrow('Выберите год поступления')
  })

  it('builds nearby options around today', () => {
    expect(admissionYearOptions(new Date('2026-03-01T00:00:00Z'), 1, 1)).toEqual([2025, 2026, 2027])
  })

  it('requires a non-empty specialty name', () => {
    expect(requireSpecialtyName('  Менеджмент ')).toBe('Менеджмент')
    expect(() => requireSpecialtyName('   ')).toThrow('Укажите специальность')
  })
})
