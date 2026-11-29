// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { loadPlannerData } from '@/features/planner/planner-data'
import { CourseStructure } from './CourseStructure'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('creates a shared deadline, updates planning dates through its links, and deletes it', async () => {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const [course] = await repository.listCourses(group!.id)
  const quiz = await repository.createAssessment(DEMO_USER_ID, {
    courseId: course!.id, title: 'Проверочная A', weightBps: 0, isRequired: false,
  })
  const project = await repository.createAssessment(DEMO_USER_ID, {
    courseId: course!.id, title: 'Проект B', weightBps: 0, isRequired: false,
  })
  render(createElement(CourseStructure, { repository, userId: DEMO_USER_ID, course: course!, canEdit: true }))

  const region = within(await screen.findByRole('region', { name: 'Дедлайны курса' }))
  fireEvent.click(region.getByRole('button', { name: 'Добавить дедлайн' }))
  fireEvent.change(region.getByLabelText('Название дедлайна'), { target: { value: 'Сдача двух работ' } })
  fireEvent.change(region.getByLabelText('Дата сдачи'), { target: { value: '2026-12-03' } })
  fireEvent.change(region.getByLabelText('Описание'), { target: { value: 'Загрузить файл' } })
  fireEvent.click(region.getByRole('button', { name: 'Сохранить дедлайн' }))
  const select = await region.findByLabelText('Работа')
  fireEvent.change(select, { target: { value: quiz.id } })
  fireEvent.click(region.getByRole('button', { name: 'Сохранить связь' }))
  await region.findByText('Связь сохранена')
  fireEvent.change(select, { target: { value: project.id } })
  fireEvent.change(region.getByLabelText('Тип срока'), { target: { value: 'soft' } })
  fireEvent.click(region.getByRole('button', { name: 'Сохранить связь' }))
  await region.findByText('Связь сохранена')
  const dates = async () => {
    const { tasks } = await loadPlannerData(repository, DEMO_USER_ID, group!.id, '2026-11-29')
    return [quiz, project].map(work => tasks.find(task => task.id === work.id)?.dueDate)
  }
  expect(await dates()).toEqual(['2026-12-03', '2026-12-03'])
  expect(region.getByText('Проект B · Мягкий')).toBeTruthy()
  fireEvent.change(region.getByLabelText('Тип срока'), { target: { value: 'info' } })
  fireEvent.click(region.getByRole('button', { name: 'Сохранить связь' }))
  await region.findByText('Проект B · Информационный')

  fireEvent.change(region.getByLabelText('Дата сдачи'), { target: { value: '2026-12-04' } })
  fireEvent.click(region.getByRole('button', { name: 'Сохранить дедлайн' }))
  await region.findByText('Дедлайн сохранён')
  expect(await dates()).toEqual(['2026-12-04', '2026-12-04'])

  fireEvent.click(region.getByRole('button', { name: 'Убрать связь' }))
  await region.findByText('Связь удалена')
  expect(await dates()).toEqual(['2026-12-04', null])

  fireEvent.click(region.getByRole('button', { name: 'Удалить дедлайн' }))
  fireEvent.click(region.getByRole('button', { name: 'Подтвердить удаление' }))
  await region.findByText('Дедлайн удалён')
  expect((await repository.listDeadlines(course!.id)).map(item => item.title)).not.toContain('Сдача двух работ')
  expect(await dates()).not.toContain('2026-12-04')
})

it('shows course deadlines to a member without offering editing actions', async () => {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const [course] = await repository.listCourses(group!.id)
  await repository.createDeadline(DEMO_USER_ID, {
    courseId: course!.id, title: 'Объявление о сдаче', dueDate: '2026-12-05',
  })
  render(createElement(CourseStructure, { repository, userId: 'student', course: course!, canEdit: false }))
  const region = within(await screen.findByRole('region', { name: 'Дедлайны курса' }))
  expect(region.getByText('Объявление о сдаче')).toBeTruthy()
  expect(region.queryAllByRole('button')).toHaveLength(0)
})
