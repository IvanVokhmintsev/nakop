import { addDays, format, parseISO } from 'date-fns'
import type { DayAllocation, PlannerTask, RankedTask } from './types'

export const APP_TIMEZONE = 'Europe/Moscow'

/** Calendar date YYYY-MM-DD in Europe/Moscow for a given instant. */
export function moscowDateString(instant: Date = new Date()): string {
  // en-CA yields YYYY-MM-DD; timeZone fixed per SPEC
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant)
}

export function addCalendarDays(dateStr: string, days: number): string {
  return format(addDays(parseISO(dateStr), days), 'yyyy-MM-dd')
}

export function horizonDates(today: string, days = 7): string[] {
  return Array.from({ length: days }, (_, index) => addCalendarDays(today, index))
}

export function compareDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

export function isWithinHorizon(dueDate: string, today: string, horizonEnd: string): boolean {
  return dueDate >= today && dueDate <= horizonEnd
}

/**
 * Cumulative feasibility: for every deadline d in the set,
 * sum(remaining for tasks due <= d) <= sum(capacity today..d).
 * Days with unknown capacity are not usable.
 */
export function canAddWithoutBreakingDeadlines(input: {
  selected: PlannerTask[]
  candidate: PlannerTask
  today: string
  capacityByDate: Record<string, number | undefined>
}): boolean {
  const set = [...input.selected, input.candidate]
  if (set.some((task) => task.dueDate === null || task.remainingMinutes === null)) {
    return false
  }

  const byDeadline = [...set].sort((a, b) => {
    const dueCmp = compareDates(a.dueDate as string, b.dueDate as string)
    if (dueCmp !== 0) return dueCmp
    return a.id.localeCompare(b.id)
  })

  const uniqueDeadlines = [...new Set(byDeadline.map((task) => task.dueDate as string))]

  for (const deadline of uniqueDeadlines) {
    const demand = byDeadline
      .filter((task) => (task.dueDate as string) <= deadline)
      .reduce((sum, task) => sum + (task.remainingMinutes as number), 0)

    const supply = sumCapacityInclusive(
      input.today,
      deadline,
      input.capacityByDate,
    )
    if (supply === null || demand > supply) return false
  }
  return true
}

/** Sum available minutes from today..endInclusive. Null if any day missing. */
export function sumCapacityInclusive(
  today: string,
  endInclusive: string,
  capacityByDate: Record<string, number | undefined>,
): number | null {
  if (endInclusive < today) return 0
  let total = 0
  let cursor = today
  while (cursor <= endInclusive) {
    const value = capacityByDate[cursor]
    if (value === undefined) return null
    total += value
    cursor = addCalendarDays(cursor, 1)
  }
  return total
}

/**
 * EDF schedule for an accepted set. Same-deadline tie-break: academic rank order.
 */
export function buildEdfSchedule(input: {
  accepted: RankedTask[]
  today: string
  horizonEnd: string
  capacityByDate: Record<string, number | undefined>
}): DayAllocation[] {
  const dates = horizonDates(input.today, 7).filter((date) => date <= input.horizonEnd)
  const remaining = new Map(
    input.accepted.map((item) => [item.task.id, item.task.remainingMinutes ?? 0]),
  )

  const ordered = [...input.accepted].sort((a, b) => {
    const dueA = a.task.dueDate ?? '9999-12-31'
    const dueB = b.task.dueDate ?? '9999-12-31'
    const dueCmp = compareDates(dueA, dueB)
    if (dueCmp !== 0) return dueCmp
    if (a.level !== b.level) return a.level - b.level
    return a.task.id.localeCompare(b.task.id)
  })

  const schedule: DayAllocation[] = dates.map((date) => ({
    date,
    items: [],
    usedMinutes: 0,
    availableMinutes:
      input.capacityByDate[date] === undefined ? null : input.capacityByDate[date]!,
  }))

  for (const ranked of ordered) {
    const task = ranked.task
    if (task.dueDate === null) continue
    let left = remaining.get(task.id) ?? 0
    if (left <= 0) continue

    for (const day of schedule) {
      if (day.date > task.dueDate) break
      if (day.availableMinutes === null) continue
      const free = day.availableMinutes - day.usedMinutes
      if (free <= 0) continue
      const chunk = Math.min(free, left)
      day.items.push({
        taskId: task.id,
        title: task.title,
        courseTitle: task.courseTitle,
        minutes: chunk,
      })
      day.usedMinutes += chunk
      left -= chunk
      if (left <= 0) break
    }
    remaining.set(task.id, left)
  }

  return schedule
}
