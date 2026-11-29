// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'
import { loadTodayDeadlines } from '@/pages/load-today-deadlines'

it('publishes one deadline to its original cohort, including members without a group', async () => {
  localStorage.clear()
  const repo = createDemoRepository()
  const [sourceGroup] = await repo.listMyGroups(DEMO_USER_ID)
  const [course] = await repo.listCourses(sourceGroup!.id)
  const peer = 'same-cohort'
  const outsider = 'other-cohort'
  await repo.joinCohort(peer, sourceGroup!)
  const otherCohort = { specialtyId: sourceGroup!.specialtyId, admissionYear: sourceGroup!.admissionYear + 1 }
  await repo.joinCohort(outsider, otherCohort)
  const deadline = await repo.createDeadline(DEMO_USER_ID, {
    courseId: course!.id, dueDate: '2026-12-01', title: 'Срок всего потока',
    audience: 'cohort', sourceNote: 'Подробности для потока',
  })
  const events = async (userId: string) => {
    const { deadlines } = await loadTodayDeadlines(repo, userId, '2026-11-29')
    return [deadlines.nearest, ...deadlines.following].filter(row => row?.assessmentId === deadline.id)
  }
  expect(await events(peer)).toMatchObject([{ title: deadline.title, canOpenCourse: false, sourceNote: deadline.sourceNote }])
  expect(await events(DEMO_USER_ID)).toMatchObject([{ title: deadline.title, canOpenCourse: true }])
  expect(await events(outsider)).toEqual([])
  await expect(repo.updateDeadline(peer, deadline.id, { title: 'Изменение' })).rejects.toThrow()

  await repo.joinCohort(DEMO_USER_ID, otherCohort)
  await repo.updateGroup(DEMO_USER_ID, sourceGroup!.id, { ...otherCohort, name: sourceGroup!.name })
  expect(await events(peer)).toHaveLength(1)
  expect(await events(outsider)).toEqual([])
  await repo.leaveCohort(peer, sourceGroup!.cohortId)
  expect(await events(peer)).toEqual([])
})
