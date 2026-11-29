/**
 * Nakop list grouping: a course's накоп belongs to the module where the offering ends.
 * Active courses are those taught in the current HSE module.
 */

export type NakopModuleSectionKey = number | 'unknown'

export interface NakopModuleSection<T> {
  key: NakopModuleSectionKey
  label: string
  rows: T[]
}

export function courseEndingModule(modules: readonly number[]): number | null {
  if (modules.length === 0) return null
  return Math.max(...modules)
}

export function courseTouchesModule(
  modules: readonly number[],
  currentModule: number | null,
): boolean {
  if (currentModule === null) return true
  return modules.includes(currentModule)
}

export function filterNakopRowsByModule<T extends { course: { modules: number[] } }>(
  rows: readonly T[],
  options: { currentModule: number | null; showOthers: boolean },
): T[] {
  if (options.showOthers || options.currentModule === null) return [...rows]
  return rows.filter((row) => courseTouchesModule(row.course.modules, options.currentModule))
}

function sectionLabel(key: NakopModuleSectionKey): string {
  if (key === 'unknown') return 'Модуль не указан'
  return `${key} модуль`
}

export function groupNakopRowsByEndingModule<T extends { course: { modules: number[] } }>(
  rows: readonly T[],
): NakopModuleSection<T>[] {
  const buckets = new Map<NakopModuleSectionKey, T[]>()
  for (const row of rows) {
    const ending = courseEndingModule(row.course.modules)
    const key: NakopModuleSectionKey = ending ?? 'unknown'
    const list = buckets.get(key)
    if (list) list.push(row)
    else buckets.set(key, [row])
  }

  const keys = [...buckets.keys()].sort((a, b) => {
    if (a === 'unknown') return 1
    if (b === 'unknown') return -1
    return a - b
  })

  return keys.map((key) => ({
    key,
    label: sectionLabel(key),
    rows: buckets.get(key)!,
  }))
}
