// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { Planner } from './Planner'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

const today = '2026-11-28'
const tomorrow = '2026-11-29'

async function setup() {
  const repo = createDemoRepository()
  const [group] = await repo.listMyGroups(DEMO_USER_ID)
  render(createElement(Planner, { repo, userId: DEMO_USER_ID, groupId: group!.id, today }))
  await screen.findByRole('heading', { name: 'Учебный план' })
  return repo
}

it('starts with one primary action and no fields, supports cancelling and returns focus', async () => {
  await setup()
  await screen.findByText('Что делать сегодня')
  expect(document.querySelectorAll('input, select')).toHaveLength(0)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  const edit = screen.getByRole('button', { name: 'Указать время' })
  fireEvent.click(edit)
  fireEvent.change(screen.getByLabelText('Минуты'), { target: { value: '90' } })
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }))
  expect(document.querySelectorAll('input, select')).toHaveLength(0)
  expect(document.activeElement).toBe(edit)
  fireEvent.click(edit)
  expect((screen.getByLabelText('Минуты') as HTMLInputElement).value).toBe('')
})

it('retains failed dates, commits explicit zero, and retries only unsaved changes', async () => {
  const repo = await setup()
  const upsert = repo.upsertCapacity.bind(repo)
  let rejectTomorrow = true
  const writes = vi.spyOn(repo, 'upsertCapacity').mockImplementation(async (id, date, minutes) => {
    if (date === tomorrow && rejectTomorrow) throw new Error('temporary')
    return upsert(id, date, minutes)
  })
  fireEvent.click(await screen.findByRole('button', { name: 'Указать время' }))
  fireEvent.change(screen.getByLabelText('Минуты'), { target: { value: '0' } })
  fireEvent.change(screen.getByLabelText('День'), { target: { value: tomorrow } })
  fireEvent.change(screen.getByLabelText('Минуты'), { target: { value: '90' } })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить время' }))
  await screen.findByRole('alert')
  expect((screen.getByLabelText('Минуты') as HTMLInputElement).value).toBe('90')
  expect(await repo.listCapacity(DEMO_USER_ID, today, '2026-12-04')).toMatchObject([{date: today, availableMinutes: 0}])
  rejectTomorrow = false
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить время' }))
  await waitFor(() => expect(screen.queryByLabelText('Минуты')).toBeNull())
  expect(writes.mock.calls.map(([, date]) => date)).toEqual([today, tomorrow, tomorrow])
  expect(await repo.listCapacity(DEMO_USER_ID, today, '2026-12-04')).toMatchObject([
    {date: today, availableMinutes: 0}, {date: tomorrow, availableMinutes: 90},
  ])
})
