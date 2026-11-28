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

describe('Priority Engine — P0', () => {
  const [base] = baseTasks()
  const capacity = {
    [TODAY]: 120,
    '2025-11-29': 30,
    '2025-11-30': 0,
    '2025-12-01': 0,
    '2025-12-02': 0,
    '2025-12-03': 0,
    '2025-12-04': 0,
  }

  function task(id: string, overrides: Partial<PlannerTask> = {}): PlannerTask {
    return { ...base!, id, targetScore: null, ...overrides }
  }

  it('reports both the later cumulative shortfall and the required-task warning', () => {
    const later = task('later', { isRequired: true, dueDate: '2025-11-29', remainingMinutes: 150 })
    const earlier = task('earlier', { isRequired: true, remainingMinutes: 60 })
    const plan = buildStudyPlan({ tasks: [earlier, later], today: TODAY, capacityByDate: capacity })

    expect(plan.accepted.map(({ task }) => task.id)).toEqual(['later'])
    expect(plan.conflicts).toMatchObject([{ taskId: 'earlier', deficitMinutes: 60 }])
    expect(plan.conflicts[0]?.message).toContain('2025-11-29')
    expect(plan.explanations).toContainEqual(expect.stringContaining('Конфликт обязательных'))
  })

  it('changes the level with weight, passing threshold, target and the real course risk', () => {
    function level(overrides: Partial<PlannerTask> = {}, status?: 'at_risk' | 'uncertain' | 'confirmed_failure') {
      return buildStudyPlan({
        tasks: [task('work', overrides)],
        today: TODAY,
        capacityByDate: capacity,
        passStatusByCourse: status === undefined ? {} : { c1: status },
      }).ranked[0]?.level
    }
    expect(level()).toBe(3)
    expect(level({ weightBps: 6000, maxGain: 6 })).toBe(1)
    expect(level({ passingScore: 8.1 })).toBe(1)
    expect(level({ targetScore: 8.5 })).toBe(2)
    expect(level({ targetScore: 9.1 })).toBe(3)
    expect(level({}, 'at_risk')).toBe(2)
    expect(level({}, 'uncertain')).toBe(3)
    expect(level({ weightBps: 6000, maxGain: 6 }, 'confirmed_failure')).toBe(3)
    expect(level({ isRequired: true }, 'confirmed_failure')).toBe(1)
  })

  it('sorts tied tasks stably, and uses full rank when EDF deadlines are the same', () => {
    const tasks = [
      task('z', { expectedScore: 9, potentialGain: 0.9, remainingMinutes: 30 }),
      task('b', { weightBps: 2000, maxGain: 2, expectedScore: 3.5, remainingMinutes: 30 }),
      task('a', { remainingMinutes: 30 }),
      task('0', { expectedScore: null, potentialGain: null, remainingMinutes: 30 }),
    ]
    for (const order of [tasks, [...tasks].reverse()]) {
      const plan = buildStudyPlan({ tasks: order, today: TODAY, capacityByDate: capacity })
      expect(plan.ranked.map(({ task }) => task.id)).toEqual(['z', 'a', 'b', '0'])
      expect(plan.schedule[0]?.items.map(({ taskId }) => taskId)).toEqual(['z', 'a', 'b', '0'])
      expect(plan.todayRecommendation?.task.id).toBe('z')
    }
  })

  it('preserves unknown days and allocates only the known minutes', () => {
    const tasks = [
      task('missing-deadline', { dueDate: null }),
      task('missing-effort', { remainingMinutes: null }),
      task('missing-capacity', { remainingMinutes: 1 }),
      task('later-known', { dueDate: '2025-11-29', remainingMinutes: 30 }),
    ]
    const plan = buildStudyPlan({ tasks, today: TODAY, capacityByDate: { '2025-11-29': 60 } })
    expect(plan.incompleteCapacity).toBe(true)
    expect(plan.schedule[0]).toMatchObject({ availableMinutes: null, usedMinutes: 0 })
    expect(plan.schedule[1]?.items).toMatchObject([{ taskId: 'later-known', minutes: 30 }])
    expect(plan.accepted[0]?.slackMinutes).toBeNull()
    expect(plan.todayRecommendation).toBeNull()
    expect(plan.conflicts).toEqual([])
    expect(plan.needsClarification.map(({ task }) => task.id).sort()).toEqual([
      'missing-capacity', 'missing-deadline', 'missing-effort',
    ])

    const withZero = buildStudyPlan({ tasks, today: TODAY, capacityByDate: { [TODAY]: 0, '2025-11-29': 60 } })
    expect(withZero.conflicts).toMatchObject([{ taskId: 'missing-capacity', deficitMinutes: 1 }])
    expect(withZero.schedule[0]?.availableMinutes).toBe(0)
  })

  it('keeps zero effort visible without booking time or recommending failed tasks', () => {
    const tasks = [
      task('ready', { remainingMinutes: 0, isRequired: true }),
      task('does-not-fit'),
      task('overdue', { dueDate: '2025-11-27' }),
      ...(['graded', 'missed', 'submitted'] as const).map((status) => task(status, { status })),
    ]
    const plan = buildStudyPlan({ tasks, today: TODAY, capacityByDate: { [TODAY]: 0 } })
    expect(plan.accepted).toMatchObject([{ task: { id: 'ready' }, level: 1, gainPerHour: null, maxGainPerHour: null }])
    expect(plan.ranked.map(({ task }) => task.id)).toEqual(['ready', 'does-not-fit'])
    expect(plan.conflicts).toMatchObject([{ taskId: 'does-not-fit', deficitMinutes: 120 }])
    expect(plan.overdue[0]?.task.status).toBe('pending')
    expect(plan.schedule.flatMap(({ items }) => items)).toEqual([])
    expect(plan.todayRecommendation).toBeNull()
  })

  it('ranks an invalid formula only by obligation and time, and retains later work in backlog', () => {
    const plan = buildStudyPlan({
      tasks: [
        task('invalid', { gradingSupported: false, weightBps: 9000, maxGain: 9, potentialGain: 7 }),
        task('beyond', { dueDate: '2025-12-05', remainingMinutes: null }),
      ],
      today: TODAY,
      capacityByDate: capacity,
    })
    expect(plan.ranked).toMatchObject([{ level: 3, gainPerHour: null, maxGainPerHour: null }])
    expect(plan.ranked[0]?.reasons).toContainEqual(expect.stringContaining('значимость неизвестна'))
    expect(plan.backlog).toMatchObject([{ task: { id: 'beyond' } }])
  })

  it('allocates all accepted minutes within both the daily budget and inclusive deadline', () => {
    const plan = buildStudyPlan({
      tasks: baseTasks(),
      today: TODAY,
      capacityByDate: { ...capacity, [TODAY]: 180, '2025-11-29': 180 },
    })
    expect(plan.todayRecommendation?.task.id).toBe('philosophy')
    expect(plan.schedule[0]?.items).toMatchObject([
      { taskId: 'philosophy', minutes: 120 }, { taskId: 'strategy', minutes: 60 },
    ])
    expect(plan.schedule[1]?.items).toMatchObject([{ taskId: 'strategy', minutes: 180 }])

    const items = plan.schedule.flatMap((day) => {
      expect(day.usedMinutes).toBeLessThanOrEqual(day.availableMinutes!)
      expect(day.usedMinutes).toBe(day.items.reduce((sum, item) => sum + item.minutes, 0))
      return day.items.map((item) => ({ ...item, date: day.date }))
    })
    for (const { task } of plan.accepted) {
      const chunks = items.filter(({ taskId }) => taskId === task.id)
      expect(chunks.reduce((sum, { minutes }) => sum + minutes, 0)).toBe(task.remainingMinutes)
      expect(chunks.every(({ date }) => date <= task.dueDate!)).toBe(true)
    }
  })
})
