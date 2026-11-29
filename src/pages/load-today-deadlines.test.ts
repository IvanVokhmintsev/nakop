import { describe, expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { admissionYearOptions } from '@/domain/admission-year'
import { loadTodayDeadlines } from './load-today-deadlines'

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

describe('loadTodayDeadlines', () => {
  it('merges deadlines from every joined group into one calendar feed', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [specialty] = await repo.listSpecialties()
    const year = admissionYearOptions()[0]!
    await repo.joinCohort(DEMO_USER_ID, { specialtyId: specialty!.id, admissionYear: year })
    const { group: extra } = await repo.createGroup(DEMO_USER_ID, {
      name: 'Вторая группа',
      specialtyId: specialty!.id,
      admissionYear: year,
    })
    const course = await repo.createCourse(DEMO_USER_ID, {
      groupId: extra.id,
      title: 'Второй предмет',
      term: '2026/2027',
      passingScore: 4,
      gradingSupported: true,
    })
    const assessment = await repo.createAssessment(DEMO_USER_ID, {
      courseId: course.id,
      title: 'Дедлайн второй группы',
      weightBps: 10000,
      isRequired: true,
    })
    await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, assessment.id, '2026-12-10')

    const data = await loadTodayDeadlines(repo, DEMO_USER_ID, '2026-11-28')
    expect(data.groups.length).toBeGreaterThanOrEqual(2)
    expect(data.deadlines.nearest).not.toBeNull()
    const titles = [data.deadlines.nearest!, ...data.deadlines.following].map((item) => item.title)
    expect(titles).toContain('Дедлайн второй группы')
    expect(
      [data.deadlines.nearest!, ...data.deadlines.following].some(
        (item) => item.groupId === extra.id && item.groupName === 'Вторая группа',
      ),
    ).toBe(true)
    expect(data.courses.some((item) => item.id === course.id && item.canEdit && item.groupName === 'Вторая группа')).toBe(
      true,
    )
  })
})
