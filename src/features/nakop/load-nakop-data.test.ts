import { describe, expect, it } from 'vitest'
import { BI4_GRADE_COURSE_KEY } from '@/data/bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { loadNakopData } from './load-nakop-data'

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

describe('loadNakopData', () => {
  it('lists courses with zero накоп until graded work is saved', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [group] = await repo.listMyGroups(DEMO_USER_ID)
    const data = await loadNakopData(repo, DEMO_USER_ID, group!.id)

    expect(data.group.id).toBe(group!.id)
    expect(data.rows.length).toBeGreaterThan(0)
    const row = data.rows.find((item) => item.course.courseKey === BI4_GRADE_COURSE_KEY)!
    expect(row.summary.valid).toBe(true)
    expect(row.summary.knownContribution).toBe(0)
    expect(row.gradedCount).toBe(0)
    expect(row.assessmentCount).toBe(3)
  })

  it('reflects a saved grade in knownContribution', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [group] = await repo.listMyGroups(DEMO_USER_ID)
    const courses = await repo.listCourses(group!.id)
    const course = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)!
    const assessments = await repo.listAssessments(course.id)
    const quiz = assessments.find((item) => item.title === 'Контрольная')!
    await repo.upsertAssessmentState(DEMO_USER_ID, {
      assessmentId: quiz.id,
      status: 'graded',
      actualScore: 8,
      expectedScore: null,
      remainingMinutes: null,
      effortMinutesOverride: null,
    })

    const data = await loadNakopData(repo, DEMO_USER_ID, group!.id)
    const row = data.rows.find((item) => item.course.id === course.id)!
    expect(row.summary.knownContribution).toBeCloseTo(2.4, 8)
    expect(row.gradedCount).toBe(1)
  })
})
