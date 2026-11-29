// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { canEditGroupStructure } from '@/data/repositories'
import { TodayAddDeadline } from './TodayAddDeadline'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('creates a deadline from Today and calls onCreated', async () => {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const membership = await repository.getMembership(group!.id, DEMO_USER_ID)
  const [course] = await repository.listCourses(group!.id)
  const onCreated = vi.fn()

  render(
    createElement(TodayAddDeadline, {
      repository,
      userId: DEMO_USER_ID,
      courses: [
        {
          id: course!.id,
          title: course!.title,
          groupId: group!.id,
          groupName: group!.name,
          canEdit: canEditGroupStructure(membership?.role),
        },
      ],
      onCreated,
    }),
  )

  fireEvent.click(screen.getByRole('button', { name: 'Добавить дедлайн' }))
  fireEvent.change(screen.getByLabelText('Курс'), { target: { value: course!.id } })
  fireEvent.change(screen.getByLabelText('Название дедлайна'), { target: { value: 'Срок со Сегодня' } })
  fireEvent.change(screen.getByLabelText('Дата сдачи'), { target: { value: '2026-12-15' } })
  fireEvent.change(screen.getByLabelText('Кому виден дедлайн'), { target: { value: 'user' } })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить дедлайн' }))

  await waitFor(() => expect(onCreated).toHaveBeenCalledOnce())
  const titles = (await repository.listDeadlines(course!.id, DEMO_USER_ID)).map((row) => row.title)
  expect(titles).toContain('Срок со Сегодня')
})

it('limits audience to personal for students without edit rights', async () => {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const [course] = await repository.listCourses(group!.id)
  await repository.joinCohort('student', group!)
  await repository.joinGroup('student', group!.id)

  render(
    createElement(TodayAddDeadline, {
      repository,
      userId: 'student',
      courses: [
        {
          id: course!.id,
          title: course!.title,
          groupId: group!.id,
          groupName: group!.name,
          canEdit: false,
        },
      ],
      onCreated: () => undefined,
    }),
  )

  fireEvent.click(screen.getByRole('button', { name: 'Добавить дедлайн' }))
  expect(screen.queryByLabelText('Кому виден дедлайн')).toBeNull()
  expect(screen.getByText('Только мне')).toBeTruthy()
})
