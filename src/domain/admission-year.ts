/** Calendar admission years (год поступления), e.g. 2024. */

const MIN_YEAR = 1990
const MAX_YEAR = 2100

export function isAdmissionYear(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_YEAR && value <= MAX_YEAR
}

/** Nearby admission years for a select: past intakes and a couple ahead. */
export function admissionYearOptions(today = new Date(), past = 6, future = 1): number[] {
  const current = today.getFullYear()
  const years: number[] = []
  for (let year = current - past; year <= current + future; year += 1) {
    years.push(year)
  }
  return years
}

export function requireAdmissionYear(value: number): number {
  if (!isAdmissionYear(value)) throw new Error('Выберите год поступления')
  return value
}

export function requireSpecialtyName(value: string): string {
  const text = value.trim()
  if (!text || [...text].length > 120) throw new Error('Укажите специальность')
  return text
}
