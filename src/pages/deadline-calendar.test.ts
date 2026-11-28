import { describe, expect, it } from 'vitest'
import {
  buildDeadlineCalendarMonth,
  shiftMonth,
  type DeadlineCalendarItem,
} from './deadline-calendar'

function item(
  overrides: Partial<DeadlineCalendarItem> & Pick<DeadlineCalendarItem, 'assessmentId' | 'dueDate'>,
): DeadlineCalendarItem {
  return {
    courseId: 'c1',
    courseTitle: 'Курс',
    title: overrides.title ?? overrides.assessmentId,
    ...overrides,
  }
}

describe('buildDeadlineCalendarMonth', () => {
  it('builds a Monday-first grid for the month and marks today', () => {
    const month = buildDeadlineCalendarMonth({
      month: '2026-11',
      today: '2026-11-28',
      items: [],
    })

    expect(month.year).toBe(2026)
    expect(month.month).toBe(11)
    expect(month.label).toBe('ноябрь 2026')
    expect(month.weeks).toHaveLength(6)
    expect(month.weeks[0]!.map((cell) => cell.date)).toEqual([
      '2026-10-26',
      '2026-10-27',
      '2026-10-28',
      '2026-10-29',
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
    ])
    expect(month.weeks[5]!.map((cell) => cell.dayOfMonth)).toEqual([30, 1, 2, 3, 4, 5, 6])
    const todayCell = month.weeks.flat().find((cell) => cell.date === '2026-11-28')
    expect(todayCell).toMatchObject({
      dayOfMonth: 28,
      inCurrentMonth: true,
      isToday: true,
      items: [],
    })
    expect(month.weeks.flat().filter((cell) => cell.isToday)).toHaveLength(1)
  })

  it('attaches deadlines to matching days and keeps day order', () => {
    const month = buildDeadlineCalendarMonth({
      month: '2026-12',
      today: '2026-11-28',
      items: [
        item({ assessmentId: 'b', dueDate: '2026-12-04', title: 'Эссе' }),
        item({ assessmentId: 'a', dueDate: '2026-12-04', title: 'Доклад' }),
        item({ assessmentId: 'later', dueDate: '2026-12-11', title: 'Зачёт' }),
        item({ assessmentId: 'other-month', dueDate: '2026-11-30', title: 'Вне месяца' }),
      ],
    })

    const dec4 = month.weeks.flat().find((cell) => cell.date === '2026-12-04')
    expect(dec4?.items.map((entry) => entry.assessmentId)).toEqual(['a', 'b'])
    expect(month.weeks.flat().find((cell) => cell.date === '2026-12-11')?.items).toHaveLength(1)
    // Leading overflow day from November keeps its deadline marker.
    expect(month.weeks.flat().find((cell) => cell.date === '2026-11-30')?.items.map((entry) => entry.assessmentId)).toEqual([
      'other-month',
    ])
    expect(month.weeks.flat().every((cell) => !cell.isToday)).toBe(true)
  })
})

describe('shiftMonth', () => {
  it('moves to the previous and next calendar month', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2025-12', 1)).toBe('2026-01')
  })
})
