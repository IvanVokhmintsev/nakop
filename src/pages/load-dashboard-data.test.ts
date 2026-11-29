import { describe, expect, it } from 'vitest'
import { BI4_GRADE_COURSE_KEY } from '@/data/bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { dashboardNextStep, loadDashboardData, passStatusLabel, selectUpcomingDeadlines } from './load-dashboard-data'

describe('loadDashboardData', () => {
  it('returns setup steps and no invented plan metrics for fresh demo seed', async () => {
    const storage = createMemoryStorage()
    const repo = createDemoRepository(storage)
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const groupId = groups[0]!.id

    const data = await loadDashboardData(repo, DEMO_USER_ID, groupId, '2026-11-28')

    expect(data.group).toMatchObject({
      name: 'Бизнес-информатика, 4 курс',
      admissionYear: 2023,
    })
    expect(data.courses.length).toBeGreaterThan(0)
    expect(data.setupSteps.map((step) => step.title).join(' ')).not.toMatch(/время/i)
    expect(data.incompleteDataWarnings.join(' ')).not.toMatch(/время/i)
    expect(data.todayCapacityMinutes).toBeNull()
    expect(dashboardNextStep(data).label).toBe('Открыть «Контрольная»')
    expect(dashboardNextStep(data).href).toBe(`/g/${groupId}/courses/${data.deadlines.nearest?.courseId}`)
    expect(data.plan).not.toBeNull()
    expect(data.plan?.incompleteCapacity).toBe(true)
    expect(data.plan?.todayRecommendation).toBeNull()
    expect(data.upcomingDeadlines[0]).toMatchObject({
      title: 'Промежуточная аттестация',
      courseTitle: 'Современный менеджмент данных',
      dueDate: '2026-10-20',
      isOverdue: true,
    })
    expect(data.upcomingDeadlines).toHaveLength(8)
    expect(data.upcomingDeadlines.some((item) => item.title === 'Контрольная' && item.dueDate === '2026-12-02')).toBe(true)
    expect(passStatusLabel('at_risk')).toMatch(/риск/i)
  })

  it('leads the owner and a newly joined editor to course setup', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [specialty] = await repo.listSpecialties()
    await repo.joinCohort(DEMO_USER_ID, { specialtyId: specialty!.id, admissionYear: 2024 })
    const { group } = await repo.createGroup(DEMO_USER_ID, {
      name: 'Демо группа', specialtyId: specialty!.id, admissionYear: 2024,
    })
    const load = (userId: string) => loadDashboardData(repo, userId, group.id, '2026-11-28')
    expect(dashboardNextStep(await load(DEMO_USER_ID)).href).toBe(`/g/${group.id}/courses?add=course`)
    const course = await repo.createCourse(DEMO_USER_ID, {
      groupId: group.id, title: 'Демо курс', term: '2026', passingScore: 4, gradingSupported: true,
    })
    expect(dashboardNextStep(await load(DEMO_USER_ID)).href).toBe(`/g/${group.id}/courses/${course.id}?view=structure&add=work`)
    await repo.joinCohort('student', group)
    await repo.joinGroup('student', group.id)
    expect(dashboardNextStep(await load('student')).href).toBe(
      `/g/${group.id}/courses/${course.id}?view=structure&add=work`,
    )
  })

  it('surfaces today recommendation after capacity is set', async () => {
    const storage = createMemoryStorage()
    const repo = createDemoRepository(storage)
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const groupId = groups[0]!.id
    const courses = await repo.listCourses(groupId)
    const course = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)
    const assessments = await repo.listAssessments(course!.id)
    const quiz = assessments.find((item) => item.title === 'Контрольная')

    await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, quiz!.id, '2026-11-28')
    await repo.upsertAssessmentState(DEMO_USER_ID, {
      assessmentId: quiz!.id,
      status: 'pending',
      actualScore: null,
      expectedScore: null,
      effortMinutesOverride: null,
      remainingMinutes: 60,
    })
    await repo.upsertCapacity(DEMO_USER_ID, '2026-11-28', 120)

    const data = await loadDashboardData(repo, DEMO_USER_ID, groupId, '2026-11-28')
    expect(data.todayCapacityMinutes).toBe(120)
    expect(data.setupSteps.map((step) => step.title).join(' ')).not.toMatch(/время/i)
    expect(dashboardNextStep(data).href).toBe(`/g/${groupId}/courses/${course!.id}?work=${quiz!.id}`)
    expect(data.plan?.todayRecommendation?.task.title).toBe('Контрольная')
  })

  it('leads with the nearest deadline and lists the later ones by date', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const data = await loadDashboardData(repo, DEMO_USER_ID, groups[0]!.id, '2026-11-28')

    expect(data.deadlines.nearest).toMatchObject({
      title: 'Контрольная',
      courseTitle: 'Стратегический менеджмент',
      dueDate: '2026-12-02',
    })
    expect(data.deadlines.following.map((item) => item.dueDate)).toEqual(
      [...data.deadlines.following.map((item) => item.dueDate)].sort(),
    )
    expect(data.deadlines.following[0]).toMatchObject({
      courseTitle: 'Правовая грамотность',
      dueDate: '2026-12-04',
    })
    expect(data.deadlines.following.some((item) => item.dueDate < '2026-11-28')).toBe(false)
  })
})

describe('selectUpcomingDeadlines', () => {
  it('keeps the earliest open deadline first and drops dates before today', () => {
    const result = selectUpcomingDeadlines([
      { assessmentId: 'late', courseId: 'c', courseTitle: 'Философия', title: 'Зачёт', dueDate: '2026-12-11', groupId: 'g', groupName: 'Группа' },
      { assessmentId: 'past', courseId: 'c', courseTitle: 'Философия', title: 'Старое', dueDate: '2026-10-01', groupId: 'g', groupName: 'Группа' },
      { assessmentId: 'b', courseId: 'c', courseTitle: 'Право', title: 'Эссе', dueDate: '2026-12-04', groupId: 'g', groupName: 'Группа' },
      { assessmentId: 'a', courseId: 'c', courseTitle: 'Право', title: 'Доклад', dueDate: '2026-12-04', groupId: 'g', groupName: 'Группа' },
    ], '2026-11-28')

    expect(result.nearest).toMatchObject({ assessmentId: 'a', title: 'Доклад' })
    expect(result.following.map((item) => item.assessmentId)).toEqual(['b', 'late'])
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
