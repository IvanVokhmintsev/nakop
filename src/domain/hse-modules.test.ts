import { describe, expect, it } from 'vitest'
import {
  currentHseModule,
  formatModulesLabel,
  looksLikeSessionAssessment,
  parseModulesFromWhenTaught,
  suggestSessionDueDate,
} from './hse-modules'

describe('parseModulesFromWhenTaught', () => {
  it('parses lists, ranges and single modules', () => {
    expect(parseModulesFromWhenTaught('4-й курс, 1, 2 модуль')).toEqual([1, 2])
    expect(parseModulesFromWhenTaught('1-й курс, 1-3 модуль')).toEqual([1, 2, 3])
    expect(parseModulesFromWhenTaught('4-й курс, 3 модуль')).toEqual([3])
    expect(parseModulesFromWhenTaught('2-й курс, 1-4 модуль')).toEqual([1, 2, 3, 4])
  })
})

describe('currentHseModule', () => {
  it('reports module 2 for late November 2026', () => {
    expect(currentHseModule(new Date('2026-11-28T12:00:00+03:00'))).toBe(2)
  })
})

describe('session helpers', () => {
  it('labels modules and suggests session due dates for exams', () => {
    expect(formatModulesLabel([1, 2])).toBe('1, 2 модули')
    expect(looksLikeSessionAssessment('Экзамен')).toBe(true)
    expect(looksLikeSessionAssessment('Посещаемость')).toBe(false)
    expect(suggestSessionDueDate(2)).toBe('2026-12-30')
  })
})
