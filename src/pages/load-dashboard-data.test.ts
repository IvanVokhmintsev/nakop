import { describe, expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { loadDashboardData, passStatusLabel } from './load-dashboard-data'

describe('loadDashboardData', () => {
  it('returns setup steps and no invented plan metrics for fresh demo seed', async () => {
    const storage = createMemoryStorage()
    const repo = createDemoRepository(storage)
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const groupId = groups[0]!.id

    const data = await loadDashboardData(repo, DEMO_USER_ID, groupId, '2026-11-28')

    expect(data.group.name).toContain('Демо')
    expect(data.courses.length).toBeGreaterThan(0)
    expect(data.setupSteps.find((step) => step.id === 'capacity')?.done).toBe(false)
    expect(data.todayCapacityMinutes).toBeNull()
    expect(data.plan).not.toBeNull()
    expect(data.plan?.incompleteCapacity).toBe(true)
    expect(data.plan?.todayRecommendation).toBeNull()
    expect(data.upcomingDeadlines.map((item) => item.title)).toEqual([
      'Домашние задания: ДЗ-1',
      'Контрольная',
      'Домашние задания: ДЗ-2',
      'Домашние задания: ДЗ-3',
      'Экзамен',
    ])
    expect(data.upcomingDeadlines[0]?.dueDate).toBe('2026-11-29')
    expect(passStatusLabel('at_risk')).toMatch(/риск/i)
  })

  it('surfaces today recommendation after capacity is set', async () => {
    const storage = createMemoryStorage()
    const repo = createDemoRepository(storage)
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const groupId = groups[0]!.id
    const courses = await repo.listCourses(groupId)
    const assessments = await repo.listAssessments(courses[0]!.id)
    const quiz = assessments.find((item) => item.title === 'Контрольная')!

    await repo.updateAssessment(DEMO_USER_ID, quiz.id, {
      dueDate: '2026-11-28',
    })
    await repo.upsertCapacity(DEMO_USER_ID, '2026-11-28', 120)

    const data = await loadDashboardData(repo, DEMO_USER_ID, groupId, '2026-11-28')
    expect(data.todayCapacityMinutes).toBe(120)
    expect(data.setupSteps.find((step) => step.id === 'capacity')?.done).toBe(true)
    expect(data.plan?.todayRecommendation?.task.title).toMatch(/Контрольная|ДЗ-1/)
  })
})

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}
