/** Academic years as YYYY/YYYY+1 (e.g. 2025/2026). */

const YEAR_PATTERN = /^\d{4}\/\d{4}$/

export function isAcademicYear(value: string): boolean {
  if (!YEAR_PATTERN.test(value.trim())) return false
  const [startText, endText] = value.trim().split('/')
  const start = Number(startText)
  const end = Number(endText)
  return Number.isInteger(start) && end === start + 1
}

/** Current HSE-style year: from September the new year starts. */
export function currentAcademicYear(today = new Date()): string {
  const calendarYear = today.getFullYear()
  const start = today.getMonth() >= 8 ? calendarYear : calendarYear - 1
  return `${start}/${start + 1}`
}

/** Nearby years for a select: previous, current, and a few ahead. */
export function academicYearOptions(today = new Date(), past = 2, future = 3): string[] {
  const current = currentAcademicYear(today)
  const start = Number(current.slice(0, 4))
  const years: string[] = []
  for (let year = start - past; year <= start + future; year += 1) {
    years.push(`${year}/${year + 1}`)
  }
  return years
}

export function requireAcademicYear(value: string): string {
  const text = value.trim()
  if (!isAcademicYear(text)) throw new Error('Выберите учебный год')
  return text
}
