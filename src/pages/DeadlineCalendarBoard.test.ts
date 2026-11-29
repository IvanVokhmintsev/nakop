// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { DeadlineCalendarBoard } from './DeadlineCalendarBoard'
import type { DashboardDeadline } from './load-dashboard-data'

vi.mock('@/lib/download-text-file', () => ({
  downloadTextFile: vi.fn(),
}))

import { downloadTextFile } from '@/lib/download-text-file'

afterEach(() => {
  cleanup()
  vi.mocked(downloadTextFile).mockReset()
})

const nearest: DashboardDeadline = {
  assessmentId: 'a1',
  courseId: 'c1',
  courseTitle: 'Алгоритмы',
  title: 'ДЗ 1',
  dueDate: '2026-12-01',
  groupId: 'g1',
  groupName: 'БИ-4',
}

describe('DeadlineCalendarBoard export', () => {
  it('downloads an .ics file with upcoming deadlines', () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(DeadlineCalendarBoard, {
          today: '2026-11-28',
          nearest,
          following: [],
          userId: 'user-1',
        }),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Скачать снимок .ics' }))

    expect(downloadTextFile).toHaveBeenCalledOnce()
    const [filename, contents, mime] = vi.mocked(downloadTextFile).mock.calls[0]!
    expect(filename).toBe('adss-deadlines.ics')
    expect(mime).toBe('text/calendar;charset=utf-8')
    expect(contents).toContain('BEGIN:VCALENDAR')
    expect(contents).toContain('SUMMARY:ДЗ 1')
    expect(contents).toContain('DTSTART;VALUE=DATE:20261201')
    expect(screen.getByRole('status').textContent).toBe('Снимок скачан · дедлайнов: 1')
    expect(screen.getByRole('grid', { name: /декабрь 2026/i })).toBeTruthy()
    expect(screen.getByRole('gridcell', { name: '1 декабря, дедлайнов: 1' }).getAttribute('aria-selected')).toBe('true')
  })

  it('disables snapshot export when there are no deadlines', () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(DeadlineCalendarBoard, {
          today: '2026-11-28',
          nearest: null,
          following: [],
          userId: 'user-1',
        }),
      ),
    )

    expect(
      (screen.getByRole('button', { name: 'Скачать снимок .ics' }) as HTMLButtonElement).disabled,
    ).toBe(true)
  })

  it('explains that live subscription needs Supabase in demo mode', async () => {
    render(
      createElement(
        MemoryRouter,
        null,
        createElement(DeadlineCalendarBoard, {
          today: '2026-11-28',
          nearest,
          following: [],
          userId: 'user-1',
        }),
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Получить ссылку подписки' }))
    expect(await screen.findByRole('status')).toBeTruthy()
    expect(screen.getByRole('status').textContent ?? '').toMatch(/Supabase|демо|\.ics/i)
  })
})
