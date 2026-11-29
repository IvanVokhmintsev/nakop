import { describe, expect, it } from 'vitest'
import { buildDeadlineCalendarIcs, type DeadlineIcsItem } from './deadline-ics'

function item(
  overrides: Partial<DeadlineIcsItem> & Pick<DeadlineIcsItem, 'assessmentId' | 'dueDate' | 'title'>,
): DeadlineIcsItem {
  return {
    courseTitle: 'Курс',
    ...overrides,
  }
}

describe('buildDeadlineCalendarIcs', () => {
  it('builds a valid VCALENDAR with all-day VEVENTs for each deadline', () => {
    const ics = buildDeadlineCalendarIcs(
      [
        item({
          assessmentId: 'a1',
          title: 'Домашнее задание 1',
          dueDate: '2026-12-01',
          courseTitle: 'Алгоритмы',
          groupName: 'БИ-4',
        }),
        item({
          assessmentId: 'a2',
          title: 'Эссе',
          dueDate: '2026-12-05',
          courseTitle: 'История',
        }),
      ],
      { calendarName: 'ADSS дедлайны' },
    )

    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('END:VCALENDAR')
    expect(ics).toContain('VERSION:2.0')
    expect(ics).toContain('X-WR-CALNAME:ADSS дедлайны')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(ics).toContain('SUMMARY:Домашнее задание 1')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261201')
    expect(ics).toContain('DTEND;VALUE=DATE:20261202')
    expect(ics).toContain('UID:adss-deadline-a1@adss.local')
    expect(ics).toContain('Алгоритмы')
    expect(ics).toContain('БИ-4')
    expect(ics).toContain('SUMMARY:Эссе')
    expect(ics).toContain('DTSTART;VALUE=DATE:20261205')
  })

  it('escapes commas and semicolons in SUMMARY/DESCRIPTION per RFC 5545', () => {
    const ics = buildDeadlineCalendarIcs([
      item({
        assessmentId: 'a3',
        title: 'Отчёт; черновик, v2',
        dueDate: '2026-11-30',
        courseTitle: 'Научный семинар',
      }),
    ])

    expect(ics).toContain('SUMMARY:Отчёт\\; черновик\\, v2')
  })

  it('returns an empty but valid calendar when there are no deadlines', () => {
    const ics = buildDeadlineCalendarIcs([], { calendarName: 'ADSS дедлайны' })

    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('END:VCALENDAR')
    expect(ics).not.toContain('BEGIN:VEVENT')
  })

  it('sorts events by due date then title for stable output', () => {
    const ics = buildDeadlineCalendarIcs([
      item({ assessmentId: 'b', title: 'B', dueDate: '2026-12-02' }),
      item({ assessmentId: 'a', title: 'A', dueDate: '2026-12-01' }),
      item({ assessmentId: 'c', title: 'C', dueDate: '2026-12-01' }),
    ])

    const starts = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d+)/g)].map((m) => m[1])
    expect(starts).toEqual(['20261201', '20261201', '20261202'])
    const summaries = [...ics.matchAll(/SUMMARY:([^\r\n]+)/g)].map((m) => m[1])
    expect(summaries).toEqual(['A', 'C', 'B'])
  })
})
