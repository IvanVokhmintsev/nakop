import { describe, expect, it } from 'vitest'
import { planningDueDate, indexDeadlines } from '@/domain/deadlines'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.get(key) ?? null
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

describe('deadlines separated from assessments', () => {
  it('lets one deadline cover two control items and clears an orphan primary', async () => {
    const repo = createDemoRepository(memoryStorage())
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const courses = await repo.listCourses(groups[0]!.id)
    const course = courses[0]!

    const a = await repo.createAssessment(DEMO_USER_ID, {
      courseId: course.id,
      title: 'ДЗ-1',
      weightBps: 5000,
      isRequired: true,
    })
    const b = await repo.createAssessment(DEMO_USER_ID, {
      courseId: course.id,
      title: 'ДЗ-2',
      weightBps: 5000,
      isRequired: true,
    })
    const shared = await repo.createDeadline(DEMO_USER_ID, {
      courseId: course.id,
      title: 'Срок блока ДЗ',
      dueDate: '2026-12-15',
    })
    await repo.linkAssessmentDeadline(DEMO_USER_ID, a.id, shared.id, 'primary')
    await repo.linkAssessmentDeadline(DEMO_USER_ID, b.id, shared.id, 'primary')

    const links = await repo.listAssessmentDeadlineLinks([a.id, b.id], DEMO_USER_ID)
    const byId = indexDeadlines(await repo.listDeadlines(course.id, DEMO_USER_ID))
    expect(planningDueDate(a.id, links, byId)).toBe('2026-12-15')
    expect(planningDueDate(b.id, links, byId)).toBe('2026-12-15')

    await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, a.id, null)
    const after = await repo.listDeadlines(course.id, DEMO_USER_ID)
    expect(after.some((item) => item.id === shared.id)).toBe(true)
    expect(planningDueDate(b.id, await repo.listAssessmentDeadlineLinks([b.id], DEMO_USER_ID), indexDeadlines(after))).toBe(
      '2026-12-15',
    )

    await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, b.id, null)
    expect((await repo.listDeadlines(course.id, DEMO_USER_ID)).some((item) => item.id === shared.id)).toBe(false)
  })
})
