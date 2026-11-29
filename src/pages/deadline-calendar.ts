export const WEEKDAY_LABELS = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'] as const

export interface DeadlineCalendarItem {
  assessmentId: string
  courseId: string
  courseTitle: string
  title: string
  dueDate: string
  groupId?: string
  groupName?: string
}

export interface DeadlineCalendarCell<Item extends DeadlineCalendarItem = DeadlineCalendarItem> {
  date: string
  dayOfMonth: number
  inCurrentMonth: boolean
  isToday: boolean
  items: Item[]
}

export interface DeadlineCalendarMonth<Item extends DeadlineCalendarItem = DeadlineCalendarItem> {
  /** YYYY-MM */
  key: string
  year: number
  month: number
  label: string
  weeks: DeadlineCalendarCell<Item>[][]
}

const MONTH_LABEL = new Intl.DateTimeFormat('ru-RU', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

function parseYearMonth(monthKey: string): { year: number; month: number } {
  const [yearText, monthText] = monthKey.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error(`Invalid month key: ${monthKey}`)
  }
  return { year, month }
}

function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day))
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Monday-first weekday index: Mon=0 … Sun=6 */
function mondayIndex(date: Date): number {
  return (date.getUTCDay() + 6) % 7
}

export function monthKeyFromDate(date: string): string {
  return date.slice(0, 7)
}

export function shiftMonth(monthKey: string, delta: number): string {
  const { year, month } = parseYearMonth(monthKey)
  const shifted = utcDate(year, month, 1)
  shifted.setUTCMonth(shifted.getUTCMonth() + delta)
  return formatMonthKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1)
}

export function buildDeadlineCalendarMonth<Item extends DeadlineCalendarItem>(input: {
  month: string
  today: string
  items: Item[]
}): DeadlineCalendarMonth<Item> {
  const { year, month } = parseYearMonth(input.month)
  const firstOfMonth = utcDate(year, month, 1)
  const gridStart = utcDate(year, month, 1)
  gridStart.setUTCDate(1 - mondayIndex(firstOfMonth))

  const itemsByDate = new Map<string, Item[]>()
  for (const item of input.items) {
    const bucket = itemsByDate.get(item.dueDate) ?? []
    bucket.push(item)
    itemsByDate.set(item.dueDate, bucket)
  }
  for (const bucket of itemsByDate.values()) {
    bucket.sort(
      (left, right) =>
        left.title.localeCompare(right.title, 'ru') ||
        left.assessmentId.localeCompare(right.assessmentId),
    )
  }

  const weeks: DeadlineCalendarCell<Item>[][] = []
  const cursor = new Date(gridStart)
  for (let week = 0; week < 6; week += 1) {
    const row: DeadlineCalendarCell<Item>[] = []
    for (let day = 0; day < 7; day += 1) {
      const date = toIsoDate(cursor)
      row.push({
        date,
        dayOfMonth: cursor.getUTCDate(),
        inCurrentMonth: date.startsWith(input.month),
        isToday: date === input.today,
        items: itemsByDate.get(date) ?? [],
      })
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
    weeks.push(row)
    if (cursor.getUTCMonth() + 1 !== month && week >= 3) break
  }

  // Drop a trailing week that is entirely outside the current month.
  while (
    weeks.length > 4 &&
    weeks[weeks.length - 1]!.every((cell) => !cell.inCurrentMonth)
  ) {
    weeks.pop()
  }

  const rawLabel = MONTH_LABEL.format(firstOfMonth)
  return {
    key: input.month,
    year,
    month,
    label: rawLabel.replace(/\s*г\.?$/u, ''),
    weeks,
  }
}
