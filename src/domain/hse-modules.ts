/**
 * HSE modular calendar helpers.
 * Typowy график 2026/2027: приказ НИУ ВШЭ 6.18-01/300925-3.
 * Session after a module is selective — only exam-like controls get session due dates.
 */

export type HseModule = 1 | 2 | 3 | 4

export interface HseModuleWindow {
  module: HseModule
  teachingStart: string
  teachingEnd: string
  sessionStart: string
  sessionEnd: string
}

/** Official typical calendar for 2026/2027 (Moscow). */
export const HSE_MODULES_2026_2027: readonly HseModuleWindow[] = [
  { module: 1, teachingStart: '2026-09-01', teachingEnd: '2026-10-25', sessionStart: '2026-10-26', sessionEnd: '2026-10-31' },
  { module: 2, teachingStart: '2026-11-01', teachingEnd: '2026-12-20', sessionStart: '2026-12-21', sessionEnd: '2026-12-30' },
  { module: 3, teachingStart: '2027-01-09', teachingEnd: '2027-03-24', sessionStart: '2027-03-25', sessionEnd: '2027-03-31' },
  { module: 4, teachingStart: '2027-04-01', teachingEnd: '2027-06-20', sessionStart: '2027-06-21', sessionEnd: '2027-06-30' },
] as const

export function isHseModule(value: number): value is HseModule {
  return Number.isInteger(value) && value >= 1 && value <= 4
}

export function requireHseModules(values: number[]): HseModule[] {
  const modules: HseModule[] = []
  for (const value of values) {
    if (!isHseModule(value)) throw new Error('Модуль должен быть числом от 1 до 4')
    if (!modules.includes(value)) modules.push(value)
  }
  return modules.sort((a, b) => a - b)
}

/** Parse «1, 2 модуль», «1-3 модуль», «3 модуль» from HSE «Когда читается». */
export function parseModulesFromWhenTaught(whenTaught: string | null | undefined): HseModule[] {
  if (!whenTaught) return []
  const text = whenTaught.toLowerCase().replace(/\s+/g, ' ')
  const modulePart = text.match(/((?:\d\s*[-–—,и]\s*)*\d)\s*модул/)
  if (!modulePart) return []
  const chunk = modulePart[1]!
  const modules = new Set<HseModule>()
  for (const range of chunk.split(/[,и]/)) {
    const cleaned = range.trim()
    if (!cleaned) continue
    const span = cleaned.match(/^(\d)\s*[-–—]\s*(\d)$/)
    if (span) {
      const from = Number(span[1])
      const to = Number(span[2])
      for (let m = Math.min(from, to); m <= Math.max(from, to); m += 1) {
        if (isHseModule(m)) modules.add(m)
      }
      continue
    }
    const single = Number(cleaned)
    if (isHseModule(single)) modules.add(single)
  }
  return [...modules].sort((a, b) => a - b)
}

export function formatModulesLabel(modules: readonly number[]): string {
  if (modules.length === 0) return 'модули не указаны'
  if (modules.length === 1) return `${modules[0]} модуль`
  const sorted = [...modules].sort((a, b) => a - b)
  const contiguous = sorted.every((value, index) => index === 0 || value === sorted[index - 1]! + 1)
  if (contiguous && sorted.length > 2) {
    return `${sorted[0]}–${sorted[sorted.length - 1]} модули`
  }
  return `${sorted.join(', ')} модули`
}

export function moduleWindow(
  module: HseModule,
  academicYear = '2026/2027',
): HseModuleWindow | null {
  if (academicYear !== '2026/2027') return null
  return HSE_MODULES_2026_2027.find((item) => item.module === module) ?? null
}

function moscowDay(today: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(today)
}

/** Current teaching/session module for the typical HSE calendar. */
export function currentHseModule(today = new Date(), academicYear = '2026/2027'): HseModule | null {
  if (academicYear !== '2026/2027') return null
  const day = moscowDay(today)
  for (const window of HSE_MODULES_2026_2027) {
    if (day >= window.teachingStart && day <= window.sessionEnd) return window.module
  }
  return null
}

export function looksLikeSessionAssessment(title: string): boolean {
  // Mid-module контрольные stay without automatic session due dates.
  return /(экзамен|exam|зач[её]т|защит|итогов|сесси)/i.test(title.trim())
}

/** Suggest due date: session end of the assessment module (selective exams). */
export function suggestSessionDueDate(
  module: HseModule | null | undefined,
  academicYear = '2026/2027',
): string | null {
  if (!module) return null
  return moduleWindow(module, academicYear)?.sessionEnd ?? null
}
