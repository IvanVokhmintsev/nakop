import { describe, expect, it } from 'vitest'
import type { PlannerTask } from '@/domain/types'
import { selectUpcomingDeadlines } from './upcoming-deadlines'

function task(overrides: Partial<PlannerTask> & Pick<PlannerTask, 'id' | 'dueDate' | 'status'>): PlannerTask {
  return {
    title: overrides.title ?? overrides.id,
    weightBps: 1000,
    isRequired: false,
    blockingMinScore: null,
    expectedScore: null,
    remainingMinutes: 60,
    effortSource: 'editor',
    courseId: 'c1',
    courseTitle: 'Курс',
    gradingSupported: true,
    passingScore: 4,
    targetScore: null,
    maxPossible: 10,
    maxGain: 1,
    potentialGain: null,
    ...overrides,
  }
}

describe('selectUpcomingDeadlines', () => {
  it('returns open assessments with due dates sorted ascending', () => {
    const items = selectUpcomingDeadlines(
      [
        task({ id: 'later', dueDate: '2026-12-10', status: 'pending', title: 'Эссе' }),
        task({ id: 'soon', dueDate: '2026-11-30', status: 'in_progress', title: 'КР' }),
        task({ id: 'done', dueDate: '2026-11-29', status: 'graded', title: 'Тест' }),
        task({ id: 'none', dueDate: null, status: 'pending', title: 'Без срока' }),
      ],
      '2026-11-28',
    )

    expect(items.map((item) => item.assessmentId)).toEqual(['soon', 'later'])
    expect(items[0]).toMatchObject({
      title: 'КР',
      dueDate: '2026-11-30',
      isOverdue: false,
    })
  })

  it('marks overdue open work and keeps it first by date', () => {
    const items = selectUpcomingDeadlines(
      [
        task({ id: 'future', dueDate: '2026-12-01', status: 'pending' }),
        task({ id: 'late', dueDate: '2026-11-20', status: 'pending', isRequired: true }),
      ],
      '2026-11-28',
    )

    expect(items[0]).toMatchObject({
      assessmentId: 'late',
      isOverdue: true,
      isRequired: true,
    })
    expect(items[1]?.isOverdue).toBe(false)
  })

  it('respects limit', () => {
    const tasks = Array.from({ length: 5 }, (_, index) =>
      task({
        id: `a${index}`,
        dueDate: `2026-12-0${index + 1}`,
        status: 'pending',
      }),
    )
    expect(selectUpcomingDeadlines(tasks, '2026-11-28', 3)).toHaveLength(3)
  })
})
