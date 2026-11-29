// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BI4_GRADE_COURSE_KEY } from '@/data/bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { CourseGrades } from './CourseGrades'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function setup() {
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const courses = await repository.listCourses(group!.id)
  const course = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)
  const onSaved = vi.fn()
  const props = { repository, course: course!, userId: DEMO_USER_ID, onSaved }
  return { ...render(createElement(CourseGrades, props)), ...props }
}

async function flushAutosave() {
  await vi.advanceTimersByTimeAsync(500)
  await waitFor(() => {
    /* settle microtasks from repository */
  })
}

describe('Личные оценки · интерактивная формула', () => {
  it('показывает все элементы формулы сразу, без раскрытия списка', async () => {
    await setup()
    const formula = await screen.findByLabelText('Формула оценки')
    expect(within(formula).getByText('Контрольная')).toBeTruthy()
    expect(within(formula).getByText('Проект')).toBeTruthy()
    expect(within(formula).getByText('Экзамен')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Сохранить работу' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Сохранить цель' })).toBeNull()
    expect(screen.queryByText('Мои работы')).toBeNull()
  })

  it('даёт только статусы «сдано» и «планируемая оценка»', async () => {
    await setup()
    const status = await screen.findByLabelText('Статус · Контрольная')
    const options = within(status).getAllByRole('option').map((item) => item.textContent)
    expect(options).toEqual(['планируемая оценка', 'сдано'])
  })

  it('выравнивает слот «+» у первой строки и помечает блокирующий элемент замком', async () => {
    await setup()
    const formula = await screen.findByLabelText('Формула оценки')
    const plusSlots = formula.querySelectorAll('[aria-hidden="true"]')
    const operators = [...plusSlots].filter((node) => node.textContent === '+')
    expect(operators).toHaveLength(3)
    expect(operators[0]!.className).toMatch(/invisible/)
    expect(operators[0]!.className).toMatch(/min-w-4/)
    expect(operators[1]!.className).not.toMatch(/invisible/)

    const examRow = formula.querySelector('#formula-term-00000000-0000-4000-8000-000000000102')
    expect(examRow).toBeTruthy()
    expect(within(examRow as HTMLElement).getByText('Блокирующий элемент, минимум 4')).toBeTruthy()
    expect(within(examRow as HTMLElement).getByText(/мин\. 4/)).toBeTruthy()
    expect(examRow!.querySelector('svg.lucide-lock')).toBeTruthy()

    const quizRow = formula.querySelector('#formula-term-00000000-0000-4000-8000-000000000100')
    expect(within(quizRow as HTMLElement).queryByText(/Блокирующий элемент/)).toBeNull()
  })

  it('пересчитывает накоп сразу и автосохраняет сдачу и цель', async () => {
    const view = await setup()
    const panel = await screen.findByLabelText('Накоп по курсу')

    const goal = screen.getByLabelText('Моя цель по курсу')
    fireEvent.change(goal, { target: { value: '7' } })

    const quizStatus = screen.getByLabelText('Статус · Контрольная')
    fireEvent.change(quizStatus, { target: { value: 'actual' } })
    const quizScore = screen.getByLabelText('Балл · Контрольная')
    fireEvent.change(quizScore, { target: { value: '8' } })

    expect(panel.textContent).toMatch(/2,4/)
    expect(within(panel).getByText('2,4 – 9,4')).toBeTruthy()

    const projectScore = screen.getByLabelText('Балл · Проект')
    fireEvent.change(projectScore, { target: { value: '7' } })
    const examScore = screen.getByLabelText('Балл · Экзамен')
    fireEvent.change(examScore, { target: { value: '7' } })
    expect(within(panel).getByText('7,3')).toBeTruthy()

    await flushAutosave()
    await waitFor(async () => {
      expect(view.onSaved.mock.calls.length).toBeGreaterThanOrEqual(2)
    })

    const assessments = await view.repository.listAssessments(view.course.id)
    const ids = assessments.map((item) => item.id)
    const saved = await view.repository.listAssessmentStates(DEMO_USER_ID, ids)
    expect(saved).toHaveLength(3)
    const quiz = assessments.find((item) => item.title === 'Контрольная')!
    expect(saved.find((item) => item.assessmentId === quiz.id)).toMatchObject({
      status: 'graded',
      actualScore: 8,
      expectedScore: null,
    })
    const project = assessments.find((item) => item.title === 'Проект')!
    expect(saved.find((item) => item.assessmentId === project.id)).toMatchObject({
      status: 'pending',
      actualScore: null,
      expectedScore: 7,
    })
    expect(await view.repository.getGoal(DEMO_USER_ID, view.course.id)).toMatchObject({
      targetScore: 7,
    })

    view.unmount()
    await setup()
    const loadedGoal = (await screen.findByLabelText('Моя цель по курсу')) as HTMLInputElement
    expect(loadedGoal.value).toBe('7')
    expect(within(await screen.findByLabelText('Накоп по курсу')).getByText('2,4 – 9,4')).toBeTruthy()
    expect((screen.getByLabelText('Балл · Контрольная') as HTMLInputElement).value).toBe('8')
    expect((screen.getByLabelText('Статус · Контрольная') as HTMLSelectElement).value).toBe('actual')
    expect((screen.getByLabelText('Статус · Проект') as HTMLSelectElement).value).toBe('planned')
  })

  it('временный сценарий с семёрками не пишется в хранилище', async () => {
    const view = await setup()
    fireEvent.change(await screen.findByLabelText('Статус · Контрольная'), {
      target: { value: 'actual' },
    })
    fireEvent.change(screen.getByLabelText('Балл · Контрольная'), { target: { value: '8' } })
    await flushAutosave()
    await waitFor(() => expect(view.onSaved).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: 'Подставить 7 во все неизвестные' }))
    expect(within(screen.getByLabelText('Накоп по курсу')).getByText('7,3')).toBeTruthy()

    const assessments = await view.repository.listAssessments(view.course.id)
    const ids = assessments.map((item) => item.id)
    const saved = await view.repository.listAssessmentStates(DEMO_USER_ID, ids)
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ actualScore: 8, expectedScore: null })
  })

  it('оценки другого пользователя не видны', async () => {
    const view = await setup()
    fireEvent.change(await screen.findByLabelText('Статус · Экзамен'), {
      target: { value: 'actual' },
    })
    fireEvent.change(screen.getByLabelText('Балл · Экзамен'), { target: { value: '5' } })
    await flushAutosave()
    await waitFor(() => expect(view.onSaved).toHaveBeenCalled())

    view.rerender(createElement(CourseGrades, { ...view, userId: 'other-user' }))
    const examStatus = await screen.findByLabelText('Статус · Экзамен')
    expect((examStatus as HTMLSelectElement).value).toBe('planned')
    expect((screen.getByLabelText('Балл · Экзамен') as HTMLInputElement).value).toBe('')
    const assessments = await view.repository.listAssessments(view.course.id)
    const ids = assessments.map((item) => item.id)
    expect(await view.repository.listAssessmentStates('other-user', ids)).toEqual([])
  })
})
