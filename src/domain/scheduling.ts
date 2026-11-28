import type { DayAllocation, PlannerTask, RankedTask } from './types'

export const APP_TIMEZONE = 'Europe/Moscow'

const moscowFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Calendar date YYYY-MM-DD in Europe/Moscow for a given instant. */
export function moscowDateString(instant: Date = new Date()): string {
  const parts = moscowFormatter.formatToParts(instant)
  return ['year', 'month', 'day'].map((part) =>
    parts.find(({ type }) => type === part)?.value,
  ).join('-')
}

export function addCalendarDays(dateStr: string, days: number): string {
  const date = new Date(`${dateStr}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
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

function capacityThrough(
  today: string,
  deadline: string,
  capacityByDate: Record<string, number | undefined>,
) {
  let knownMinutes = 0
  let complete = true
  for (let date = today; date <= deadline; date = addCalendarDays(date, 1)) {
    const value = capacityByDate[date]
    if (value === undefined) complete = false
    else knownMinutes += value
  }
  return { knownMinutes, complete }
}

/** Sum available minutes from today through the deadline. Null if any day is missing. */
export function sumCapacityInclusive(
  today: string,
  deadline: string,
  capacityByDate: Record<string, number | undefined>,
): number | null {
  const { knownMinutes, complete } = capacityThrough(today, deadline, capacityByDate)
  return complete ? knownMinutes : null
}

interface DeadlineCheck {
  selected: PlannerTask[]
  candidate: PlannerTask
  today: string
  capacityByDate: Record<string, number | undefined>
}

interface DeadlineShortfall {
  deadline: string
  deficitMinutes: number
  complete: boolean
}

/** Returns null when known time is sufficient, or undefined for invalid task data. */
export function findDeadlineShortfall(input: DeadlineCheck): DeadlineShortfall | null | undefined {
  const demandByDate = new Map<string, number>()
  for (const { dueDate, remainingMinutes } of [...input.selected, input.candidate]) {
    if (dueDate === null || dueDate < input.today || remainingMinutes === null ||
        !Number.isInteger(remainingMinutes) || remainingMinutes < 0) return undefined
    if (remainingMinutes === 0) continue
    demandByDate.set(dueDate, (demandByDate.get(dueDate) ?? 0) + remainingMinutes)
  }

  let demand = 0
  let shortfall: DeadlineShortfall | null = null
  for (const deadline of [...demandByDate.keys()].sort(compareDates)) {
    demand += demandByDate.get(deadline)!
    const { knownMinutes, complete } = capacityThrough(input.today, deadline, input.capacityByDate)
    const deficitMinutes = demand - knownMinutes
    if (deficitMinutes <= 0) continue
    if (!shortfall || (complete && !shortfall.complete) ||
        (complete === shortfall.complete && deficitMinutes > shortfall.deficitMinutes)) {
      shortfall = { deadline, deficitMinutes, complete }
    }
  }
  return shortfall
}

export function canAddWithoutBreakingDeadlines(input: DeadlineCheck): boolean {
  return findDeadlineShortfall(input) === null
}

/** Earliest deadline first. Same-deadline tasks retain their rank within each level. */
export function buildEdfSchedule(input: {
  accepted: RankedTask[]
  today: string
  horizonEnd: string
  capacityByDate: Record<string, number | undefined>
}): DayAllocation[] {
  const schedule: DayAllocation[] = horizonDates(input.today)
    .filter((date) => date <= input.horizonEnd)
    .map((date) => ({
      date,
      items: [],
      usedMinutes: 0,
      availableMinutes: input.capacityByDate[date] ?? null,
    }))

  const ordered = [...input.accepted].sort((a, b) =>
    compareDates(a.task.dueDate ?? '9999-12-31', b.task.dueDate ?? '9999-12-31') || a.level - b.level,
  )

  for (const { task } of ordered) {
    if (task.dueDate === null || task.remainingMinutes === null) continue
    let left = task.remainingMinutes
    for (const day of schedule) {
      if (left <= 0 || day.date > task.dueDate) break
      if (day.availableMinutes === null) continue
      const free = day.availableMinutes - day.usedMinutes
      if (free <= 0) continue
      const minutes = Math.min(free, left)
      day.items.push({ taskId: task.id, title: task.title, courseTitle: task.courseTitle, minutes })
      day.usedMinutes += minutes
      left -= minutes
    }
  }

  return schedule
}
