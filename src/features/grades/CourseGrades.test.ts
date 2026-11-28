// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { CourseGrades } from './CourseGrades'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

async function setup() {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const [course] = await repository.listCourses(group!.id)
  const onSaved = vi.fn()
  const props = { repository, course: course!, userId: DEMO_USER_ID, onSaved }
  return { ...render(createElement(CourseGrades, props)), ...props }
}

describe('Личные оценки', () => {
  it('persists a goal and grade, recalculates, and keeps temporary scenarios private to the view', async () => {
    const view = await setup()
    const goal = await screen.findByLabelText('Моя цель по курсу')
    fireEvent.change(goal, { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить цель' }))
    await screen.findByText('Цель сохранена')

    const quiz = within(screen.getByRole('form', { name: 'Контрольная' }))
    fireEvent.change(quiz.getByLabelText('Статус'), { target: { value: 'graded' } })
    fireEvent.change(quiz.getByLabelText('Моя оценка'), { target: { value: '8' } })
    fireEvent.click(quiz.getByText('Сохранить работу'))
    await quiz.findByText('Сохранено')
    expect(screen.getByText('2,4 – 9,4')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Подставить 7 во все неизвестные' }))
    expect(screen.getByText('7,3')).toBeTruthy()
    const assessments = await view.repository.listAssessments(view.course.id)
    const ids = assessments.map(item => item.id)
    const saved = await view.repository.listAssessmentStates(DEMO_USER_ID, ids)
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ actualScore: 8, expectedScore: null })
    expect(view.onSaved).toHaveBeenCalledTimes(2)
    view.unmount()

    await setup()
    const loaded = await screen.findByRole('spinbutton', { name: 'Моя цель по курсу' }) as HTMLInputElement
    expect(loaded.value).toBe('7')
    expect(screen.getByText('2,4 – 9,4')).toBeTruthy()
    expect(screen.queryByText('7,3')).toBeNull()
  })

  it('keeps a submitted score unknown, supports zero minutes, and requires an explicit action to record a miss', async () => {
    const view = await setup()
    const exam = within(await screen.findByRole('form', { name: 'Экзамен' }))
    fireEvent.change(exam.getByLabelText('Статус'), { target: { value: 'submitted' } })
    fireEvent.change(exam.getByLabelText('Осталось минут'), { target: { value: '0' } })
    fireEvent.click(exam.getByText('Сохранить работу'))
    await exam.findByText('Сохранено')
    const assessments = await view.repository.listAssessments(view.course.id)
    const ids = assessments.map(item => item.id)
    const saved = () => view.repository.listAssessmentStates(DEMO_USER_ID, ids)
    expect((await saved())[0]).toMatchObject({ actualScore: null, remainingMinutes: 0 })
    fireEvent.change(exam.getByLabelText('Статус'), { target: { value: 'missed' } })
    expect((await saved())[0]?.status).toBe('submitted')
    fireEvent.click(exam.getByText('Сохранить работу'))
    await exam.findByText('Сохранено')
    expect((await saved())[0]).toMatchObject({ status: 'missed', actualScore: 0 })
    view.rerender(createElement(CourseGrades, { ...view, userId: 'other-user' }))
    expect(screen.queryByText('Сохранено')).toBeNull()
    const otherExam = within(await screen.findByRole('form', { name: 'Экзамен' }))
    expect((otherExam.getByLabelText('Статус') as HTMLSelectElement).value).toBe('pending')
    expect(await view.repository.listAssessmentStates('other-user', ids)).toEqual([])
    expect((await saved())[0]).toMatchObject({ status: 'missed', actualScore: 0 })
  })
})
