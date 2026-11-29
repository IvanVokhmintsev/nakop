import { describe, expect, it } from 'vitest'
import { BI4_GRADE_COURSE_KEY } from '@/data/bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { buildDeadlineCalendarIcs } from '@/domain/deadline-ics'
import { buildDeadlineCalendarMonth } from '@/pages/deadline-calendar'
import { loadTodayDeadlines } from '@/pages/load-today-deadlines'
import { buildDeadlineFeedIcs } from './deadline-feed-ics'
import edgeSource from '../../supabase/functions/deadline-calendar-ics/index.ts?raw'

const TODAY = '2026-11-29'

describe('calendar feed for the BI 4th-year stand', () => {
  it('places every upcoming deadline on its inclusive day and keeps the uid when the date moves', async () => {
    const repo = createDemoRepository(memoryStorage())
    const today = await loadTodayDeadlines(repo, DEMO_USER_ID, TODAY)
    const upcoming = today.deadlines.nearest
      ? [today.deadlines.nearest, ...today.deadlines.following]
      : []

    expect(today.deadlines.nearest).toMatchObject({
      title: 'Контрольная',
      courseTitle: 'Стратегический менеджмент',
      dueDate: '2026-12-02',
    })
    expect(upcoming.some((item) => item.dueDate < TODAY)).toBe(false)
    expect(upcoming.some((item) => item.courseTitle === 'Правовая грамотность' && item.dueDate === '2026-12-04')).toBe(true)

    const december = buildDeadlineCalendarMonth({
      month: '2026-12',
      today: TODAY,
      items: upcoming,
    })
    expect(december.weeks.flat().find((cell) => cell.date === '2026-12-02')?.items.map((item) => item.title)).toEqual([
      'Контрольная',
    ])
    expect(december.weeks.flat().find((cell) => cell.date === '2026-12-04')?.items.map((item) => item.courseTitle)).toContain(
      'Правовая грамотность',
    )

    const feed = buildDeadlineFeedIcs(upcoming.map(toFeedRow))
    const snapshot = buildDeadlineCalendarIcs(upcoming)
    const feedEvents = parseEvents(feed)
    const snapshotEvents = parseEvents(snapshot)

    expect(feedEvents).toHaveLength(upcoming.length)
    expect(snapshotEvents.map((event) => event.start)).toEqual(feedEvents.map((event) => event.start))
    for (const item of upcoming) {
      const event = feedEvents.find((row) => row.uid === `adss-deadline-${item.assessmentId}@adss.local`)
      expect(event?.summary).toBe(item.title)
      expect(event?.start).toBe(item.dueDate.replaceAll('-', ''))
      expect(event?.end).toBe(nextDate(item.dueDate))
      expect(event?.description).toBe(
        `${item.courseTitle}\n${item.groupName}\nДедлайн ADSS (срок включительно)`,
      )
    }
    expect(feed).not.toContain('\\\\n')
    expect(physicalLineLengths(feed).every((length) => length <= 75)).toBe(true)

    const groups = await repo.listMyGroups(DEMO_USER_ID)
    const course = (await repo.listCourses(groups[0]!.id)).find((row) => row.courseKey === BI4_GRADE_COURSE_KEY)
    const quiz = (await repo.listAssessments(course!.id)).find((row) => row.title === 'Контрольная')
    await repo.syncAssessmentPrimaryDueDate(DEMO_USER_ID, quiz!.id, '2026-12-09')

    const moved = await loadTodayDeadlines(repo, DEMO_USER_ID, TODAY)
    const movedItems = moved.deadlines.nearest
      ? [moved.deadlines.nearest, ...moved.deadlines.following]
      : []
    const movedEvent = parseEvents(buildDeadlineFeedIcs(movedItems.map(toFeedRow))).find(
      (row) => row.uid === `adss-deadline-${quiz!.id}@adss.local`,
    )
    expect(movedEvent?.start).toBe('20261209')
    expect(movedEvent?.end).toBe('20261210')
    expect(buildDeadlineCalendarMonth({
      month: '2026-12',
      today: TODAY,
      items: movedItems,
    }).weeks.flat().find((cell) => cell.date === '2026-12-02')?.items).toEqual([])
  })

  it('escapes punctuation and still folds a long course title', () => {
    const ics = buildDeadlineFeedIcs([
      {
        assessmentId: 'qa-1',
        title: 'Проверка, календарь; v2',
        dueDate: '2026-12-03',
        courseTitle: 'Научно-исследовательский семинар «Навыки подготовки ВКР. Информационная бизнес-аналитика»',
        groupName: 'Бизнес-информатика, 4 курс',
      },
    ])

    expect(parseEvents(ics)[0]).toMatchObject({
      summary: 'Проверка, календарь; v2',
      start: '20261203',
      end: '20261204',
    })
    expect(ics).toContain('SUMMARY:Проверка\\, календарь\\; v2')
    expect(physicalLineLengths(ics).every((length) => length <= 75)).toBe(true)
  })

  it('is the builder used by the live subscription function', () => {
    expect(edgeSource).toContain('buildDeadlineFeedIcs')
  })
})

function toFeedRow(item: { assessmentId: string; title: string; dueDate: string; courseTitle: string; groupName?: string }) {
  return {
    assessmentId: item.assessmentId,
    title: item.title,
    dueDate: item.dueDate,
    courseTitle: item.courseTitle,
    groupName: item.groupName ?? '',
  }
}

function nextDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(year!, (month ?? 1) - 1, (day ?? 1) + 1))
  const monthText = String(next.getUTCMonth() + 1).padStart(2, '0')
  const dayText = String(next.getUTCDate()).padStart(2, '0')
  return `${next.getUTCFullYear()}${monthText}${dayText}`
}

function physicalLineLengths(ics: string): number[] {
  return ics.split('\r\n').filter((line) => line.length > 0).map((line) => new TextEncoder().encode(line).length)
}

function parseEvents(ics: string): Array<{ uid: string; summary: string; start: string; end: string; description: string }> {
  const unfolded = ics.replace(/\r\n[ \t]/g, '')
  return [...unfolded.matchAll(/BEGIN:VEVENT([\s\S]*?)END:VEVENT/g)].map((match) => {
    const body = match[1] ?? ''
    const field = (name: string) => {
      const found = body.match(new RegExp(`(?:^|\\n)${name}(?:;[^:]*)?:(.*)`))
      return unescapeIcs(found?.[1]?.trim() ?? '')
    }
    return {
      uid: field('UID'),
      summary: field('SUMMARY'),
      start: field('DTSTART'),
      end: field('DTEND'),
      description: field('DESCRIPTION'),
    }
  })
}

function unescapeIcs(value: string): string {
  return value
    .replace(/\\n/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
}

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}
