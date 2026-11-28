import { describe, expect, it } from 'vitest'
import { buildStudyPlan } from './priority-engine'
import type { PlannerTask } from './types'

/** SPEC §8.4 — today 2025-11-28 in fixture (date string only). */
const TODAY = '2025-11-28'

function baseTasks(): PlannerTask[] {
  return [
    {
      id: 'philosophy',
      courseId: 'c1',
      courseTitle: 'Философия',
      title: 'Эссе',
      dueDate: TODAY,
      remainingMinutes: 120,
      weightBps: 1000,
      expectedScore: 7,
      isRequired: false,
      blockingMinScore: null,
      status: 'pending',
      gradingSupported: true,
      passingScore: 4,
      targetScore: 7,
      maxPossible: 9,
      maxGain: 1,
      potentialGain: 0.7,
      effortSource: 'editor',
    },
    {
      id: 'strategy',
      courseId: 'c2',
      courseTitle: 'Стратегический менеджмент',
      title: 'Подготовка к экзамену',
      dueDate: '2025-11-29',
      remainingMinutes: 240,
      weightBps: 4000,
      expectedScore: 7,
      isRequired: true,
      blockingMinScore: 4,
      status: 'pending',
      gradingSupported: true,
      passingScore: 4,
      targetScore: 7,
      maxPossible: 8,
      maxGain: 4,
      potentialGain: 2.8,
      effortSource: 'editor',
    },
  ]
}

describe('Priority Engine — SPEC §8.4', () => {
  it('fits both tasks and schedules philosophy before finishing strategy', () => {
    const plan = buildStudyPlan({
      tasks: baseTasks(),
      today: TODAY,
      capacityByDate: {
        [TODAY]: 180,
        '2025-11-29': 180,
        '2025-11-30': 0,
        '2025-12-01': 0,
        '2025-12-02': 0,
        '2025-12-03': 0,
        '2025-12-04': 0,
      },
    })

    expect(plan.conflicts).toHaveLength(0)
    expect(plan.accepted.map((item) => item.task.id).sort()).toEqual([
      'philosophy',
      'strategy',
    ])

    const strategyRank = plan.ranked.find((item) => item.task.id === 'strategy')
    const philosophyRank = plan.ranked.find((item) => item.task.id === 'philosophy')
    expect(strategyRank!.level).toBeLessThan(philosophyRank!.level!)

    const today = plan.schedule.find((day) => day.date === TODAY)!
    expect(today.usedMinutes).toBeLessThanOrEqual(180)
    expect(today.items.some((item) => item.taskId === 'philosophy')).toBe(true)
    const philMinutes = today.items
      .filter((item) => item.taskId === 'philosophy')
      .reduce((sum, item) => sum + item.minutes, 0)
    expect(philMinutes).toBe(120)
  })

  it('surfaces conflict when today has only 60 minutes', () => {
    const plan = buildStudyPlan({
      tasks: baseTasks(),
      today: TODAY,
      capacityByDate: {
        [TODAY]: 60,
        '2025-11-29': 180,
        '2025-11-30': 0,
        '2025-12-01': 0,
        '2025-12-02': 0,
        '2025-12-03': 0,
        '2025-12-04': 0,
      },
    })
    expect(plan.conflicts.length).toBeGreaterThan(0)
    const acceptedIds = plan.accepted.map((item) => item.task.id)
    // Strategy can still fit across today+tomorrow; philosophy may conflict
    expect(acceptedIds).toContain('strategy')
    for (const day of plan.schedule) {
      if (day.availableMinutes !== null) {
        expect(day.usedMinutes).toBeLessThanOrEqual(day.availableMinutes)
      }
    }
  })

  it('does not plan graded work and keeps backlog beyond horizon', () => {
    const tasks = baseTasks()
    tasks.push({
      ...tasks[0]!,
      id: 'done',
      status: 'graded',
      remainingMinutes: 30,
    })
    tasks.push({
      ...tasks[0]!,
      id: 'later',
      dueDate: '2025-12-20',
      remainingMinutes: 60,
    })
    const plan = buildStudyPlan({
      tasks,
      today: TODAY,
      capacityByDate: {
        [TODAY]: 180,
        '2025-11-29': 180,
        '2025-11-30': 0,
        '2025-12-01': 0,
        '2025-12-02': 0,
        '2025-12-03': 0,
        '2025-12-04': 0,
      },
    })
    expect(plan.accepted.every((item) => item.task.id !== 'done')).toBe(true)
    expect(plan.backlog.some((item) => item.task.id === 'later')).toBe(true)
  })
})
