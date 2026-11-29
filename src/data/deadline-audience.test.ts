// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'
import { loadTodayDeadlines } from '@/pages/load-today-deadlines'

it('keeps personal deadlines out of the editor’s course and calendar', async () => {
  localStorage.clear()
  const repo = createDemoRepository()
  const [group] = await repo.listMyGroups(DEMO_USER_ID)
  const [course] = await repo.listCourses(group!.id)
  const courseId = course!.id
  const student = 'member'
  await repo.joinCohort(student, group!)
  await repo.joinGroup(student, group!.id)
  const personal = await repo.createDeadline(student, {
    courseId, title: 'Мой личный срок', dueDate: '2026-11-30', audience: 'user',
  })
  const shared = await repo.createDeadline(DEMO_USER_ID, {
    courseId, title: 'Общий срок', dueDate: '2026-11-30',
  })
  expect((await repo.listDeadlines(courseId, student)).map(row => row.id)).toContain(personal.id)
  const editorRows = (await repo.listDeadlines(courseId, DEMO_USER_ID)).map(row => row.id)
  expect(editorRows).toContain(shared.id)
  expect(editorRows).not.toContain(personal.id)
  expect(await repo.listDeadlines(courseId, 'outsider')).toEqual([])
  await expect(repo.deleteDeadline(DEMO_USER_ID, personal.id)).rejects.toThrow()
  await expect(repo.createDeadline('outsider', {
    courseId, title: 'Чужой курс', dueDate: '2026-11-30', audience: 'user',
  })).rejects.toThrow()
  const calendar = async (userId: string) => {
    const { deadlines } = await loadTodayDeadlines(repo, userId, '2026-11-29')
    return [deadlines.nearest, ...deadlines.following].map(row => row?.title)
  }
  expect(await calendar(student)).toContain(personal.title)
  expect(await calendar(DEMO_USER_ID)).not.toContain(personal.title)
})
