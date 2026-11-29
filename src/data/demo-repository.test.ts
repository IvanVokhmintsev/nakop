import { describe, expect, it } from 'vitest'
import { BI4_GRADE_COURSE_KEY } from './bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, value) },
  }
}

describe('demo repository', () => {
  it('persists an explicit zero without replacing a missing score', async () => {
    const storage = memoryStorage()
    const repo = createDemoRepository(storage)
    const [group] = await repo.listMyGroups(DEMO_USER_ID)
    const courses = await repo.listCourses(group!.id)
    const course = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)
    const [graded, pending] = await repo.listAssessments(course!.id)
    const state = { expectedScore: null, effortMinutesOverride: null, remainingMinutes: null }

    await repo.upsertAssessmentState(DEMO_USER_ID, { ...state, assessmentId: graded!.id, status: 'graded', actualScore: 0 })
    await repo.upsertAssessmentState(DEMO_USER_ID, { ...state, assessmentId: pending!.id, status: 'pending', actualScore: null })
    await expect(repo.upsertAssessmentState(DEMO_USER_ID, {
      ...state, assessmentId: pending!.id, status: 'missed', actualScore: null,
    })).rejects.toThrow()

    const reloaded = createDemoRepository(storage)
    const ids = [graded!.id, pending!.id]
    expect((await reloaded.listAssessmentStates(DEMO_USER_ID, ids)).map(({ actualScore }) => actualScore)).toEqual([0, null])
    await expect(reloaded.listAssessmentStates('another-user', ids)).resolves.toEqual([])
  })

  it('joins by group id without invite tokens and keeps the owner role', async () => {
    const storage = memoryStorage()
    const repo = createDemoRepository(storage)
    const studentId = '11111111-1111-4111-8111-111111111111'
    await repo.joinCohort(DEMO_USER_ID, { specialtyName: 'Бизнес-информатика', admissionYear: 2024 })
    await repo.joinCohort(studentId, { specialtyName: 'Бизнес-информатика', admissionYear: 2024 })
    const { group } = await repo.createGroup(DEMO_USER_ID, {
      name: 'Демо: тест',
      specialtyName: 'Бизнес-информатика',
      admissionYear: 2024,
    })
    expect(group).toMatchObject({
      specialtyName: 'Бизнес-информатика',
      admissionYear: 2024,
    })
    expect(await repo.listSpecialties()).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Бизнес-информатика' })]),
    )

    expect(await repo.listJoinableGroups(DEMO_USER_ID)).not.toContainEqual(expect.objectContaining({ id: group.id }))
    expect((await repo.listJoinableGroups(studentId)).some((item) => item.id === group.id)).toBe(true)

    const course = await repo.createCourse(DEMO_USER_ID, {
      groupId: group.id,
      title: 'Стратегический менеджмент',
      term: '2026/2027',
      modules: [2],
      passingScore: 4,
      gradingSupported: true,
    })
    const assessment = await repo.createAssessment(DEMO_USER_ID, {
      courseId: course.id,
      title: 'Контрольная',
      weightBps: 10000,
      isRequired: true,
    })
    const primary = await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, assessment.id, '2026-12-20')
    expect(primary?.dueDate).toBe('2026-12-20')

    const joined = await repo.joinGroup(studentId, group.id)
    expect(joined.membership.role).toBe('editor')
    expect((await repo.joinGroup(studentId, group.id)).membership.role).toBe('editor')
    expect(await repo.listMembers(group.id)).toHaveLength(2)

    const moved = await repo.syncAssessmentPrimaryDueDate(studentId, assessment.id, '2026-12-01')
    expect(moved?.dueDate).toBe('2026-12-01')
    await expect(repo.syncAssessmentPrimaryDueDate(
      '22222222-2222-4222-8222-222222222222',
      assessment.id,
      '2026-12-02',
    )).rejects.toThrow()

    await repo.joinCohort(DEMO_USER_ID, { specialtyId: group.specialtyId, admissionYear: 2023 })
    await repo.joinCohort(studentId, { specialtyId: group.specialtyId, admissionYear: 2023 })
    const updated = await repo.updateGroup(DEMO_USER_ID, group.id, {
      name: 'Демо: обновлено',
      specialtyId: group.specialtyId,
      admissionYear: 2023,
    })
    expect(updated).toMatchObject({
      name: 'Демо: обновлено',
      specialtyName: 'Бизнес-информатика',
      admissionYear: 2023,
    })
  })

  it('seeds the BI 4th-year stand without effort minutes and without a monitor', async () => {
    const repo = createDemoRepository(memoryStorage())
    const [group] = await repo.listMyGroups(DEMO_USER_ID)
    expect(group).toMatchObject({
      name: 'Бизнес-информатика, 4 курс',
      specialtyName: 'Бизнес-информатика',
      admissionYear: 2023,
      ownerId: DEMO_USER_ID,
    })
    const members = await repo.listMembers(group!.id)
    expect(members).toEqual([expect.objectContaining({ userId: DEMO_USER_ID, role: 'owner' })])
    const courses = await repo.listCourses(group!.id)
    expect(courses.length).toBeGreaterThan(5)
    for (const course of courses) {
      const assessments = await repo.listAssessments(course.id)
      expect(assessments.reduce((sum, item) => sum + item.weightBps, 0)).toBe(10000)
      expect(assessments.every((item) => item.defaultEffortMinutes === null)).toBe(true)
    }
  })

  it('lists seeded course reviews and upserts the signed-in user review', async () => {
    const repo = createDemoRepository(memoryStorage())
    const courses = await repo.listCourses((await repo.listMyGroups(DEMO_USER_ID))[0]!.id)
    const strategic = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)!
    const philosophy = courses.find((item) => item.courseKey === 'bi4-philosophy')!

    expect(await repo.listCourseReviews(strategic.id, DEMO_USER_ID)).toHaveLength(3)
    expect(await repo.listCourseReviews(philosophy.id, DEMO_USER_ID)).toHaveLength(0)

    const saved = await repo.upsertCourseReview(DEMO_USER_ID, {
      courseId: philosophy.id,
      effortMinutes: 75,
      difficulty: 3,
      comment: 'Мой отзыв',
    })
    expect(saved).toMatchObject({
      authorId: DEMO_USER_ID,
      courseId: philosophy.id,
      effortMinutes: 75,
      difficulty: 3,
    })
    expect(await repo.listCourseReviews(philosophy.id, DEMO_USER_ID)).toHaveLength(1)

    await repo.deleteCourseReview(DEMO_USER_ID, saved.id)
    expect(await repo.listCourseReviews(philosophy.id, DEMO_USER_ID)).toHaveLength(0)
  })
})
