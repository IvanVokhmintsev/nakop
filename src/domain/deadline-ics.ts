import { createEvents, type EventAttributes } from 'ics'

/** Minimal deadline payload for RFC 5545 / iCalendar export. */
export interface DeadlineIcsItem {
  assessmentId: string
  title: string
  /** Inclusive Europe/Moscow calendar day (YYYY-MM-DD). */
  dueDate: string
  courseTitle: string
  groupName?: string
}

export interface DeadlineIcsOptions {
  /** Shown as X-WR-CALNAME in Apple Calendar / Яндекс / Google. */
  calendarName?: string
  productId?: string
}

const DEFAULT_CALENDAR_NAME = 'ADSS дедлайны'
const DEFAULT_PRODUCT_ID = 'ADSS/nakop'

/**
 * Build an iCalendar (.ics) document for deadline export.
 * Compatible with Apple Calendar (iCloud), Яндекс.Календарь, Google Calendar, Outlook.
 * Events are all-day DATE values; DTEND is the exclusive next calendar day.
 */
export function buildDeadlineCalendarIcs(
  items: readonly DeadlineIcsItem[],
  options: DeadlineIcsOptions = {},
): string {
  const calendarName = options.calendarName ?? DEFAULT_CALENDAR_NAME
  const productId = options.productId ?? DEFAULT_PRODUCT_ID

  const sorted = [...items].sort(
    (left, right) =>
      left.dueDate.localeCompare(right.dueDate) ||
      left.title.localeCompare(right.title, 'ru') ||
      left.assessmentId.localeCompare(right.assessmentId),
  )

  const events: EventAttributes[] = sorted.map((item) => {
    const start = parseIsoDateParts(item.dueDate)
    const end = nextCalendarDay(...start)
    const descriptionParts = [item.courseTitle]
    if (item.groupName) descriptionParts.push(item.groupName)
    descriptionParts.push('Дедлайн ADSS (срок включительно)')

    return {
      title: item.title,
      description: descriptionParts.join('\n'),
      start,
      end,
      uid: `adss-deadline-${item.assessmentId}@adss.local`,
      productId,
      calName: calendarName,
      status: 'CONFIRMED',
      busyStatus: 'FREE',
      categories: ['ADSS', 'дедлайн'],
    }
  })

  const { error, value } = createEvents(events, {
    calName: calendarName,
    productId,
    method: 'PUBLISH',
  })

  if (error || value == null) {
    throw new Error(
      error instanceof Error ? error.message : 'Не удалось сформировать календарь ICS',
    )
  }

  return value
}

function parseIsoDateParts(isoDate: string): [number, number, number] {
  const [yearText, monthText, dayText] = isoDate.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    throw new Error(`Invalid ISO date: ${isoDate}`)
  }
  return [year, month, day]
}

function nextCalendarDay(
  year: number,
  month: number,
  day: number,
): [number, number, number] {
  const next = new Date(Date.UTC(year, month - 1, day + 1))
  return [next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()]
}
