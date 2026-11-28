/**
 * Map parsed HSE course card → ADSS course/assessment import draft.
 * Multi-module cards: use the latest intermediate formula as the course total.
 */

import { parseHseCourseHtml, type HseCourseHtmlExtract, type HseIntermediateFormula } from './hse-course-html'
import { parseHseGradingFormula, type ParsedGradingFormula } from './hse-grading-formula'

/** Course fields ready for repository.createCourse (without groupId). */
export interface HseImportedCourseFields {
  title: string
  courseKey: string | null
  term: string
  teacherName: string | null
  passingScore: number
  gradingSupported: boolean
  gradingNote: string | null
  sourceNote: string | null
  sourceUrl: string | null
}

/** Assessment fields ready for repository.createAssessment (without courseId). */
export interface HseImportedAssessmentFields {
  title: string
  weightBps: number
  dueDate: string | null
  isRequired: boolean
  blockingMinScore: number | null
  defaultEffortMinutes: number | null
  sourceNote: string | null
  sourceUrl: string | null
}

export interface HseCourseImportDraft {
  extract: HseCourseHtmlExtract
  selectedFormula: HseIntermediateFormula | null
  parsedFormula: ParsedGradingFormula | null
  course: HseImportedCourseFields
  assessments: HseImportedAssessmentFields[]
  /** Ready to create with grading_supported + weight sum 10000 */
  importable: boolean
  warnings: string[]
}

function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‐-–—]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

function findControl(
  extract: HseCourseHtmlExtract,
  title: string,
) {
  const needle = normalizeTitle(title)
  return extract.controls.find((item) => normalizeTitle(item.title) === needle)
    ?? extract.controls.find((item) => {
      const hay = normalizeTitle(item.title)
      return hay.includes(needle) || needle.includes(hay)
    })
}

function pickFinalFormula(formulas: HseIntermediateFormula[]): HseIntermediateFormula | null {
  if (formulas.length === 0) return null
  const withModule = formulas.filter((item) => item.module !== null)
  if (withModule.length > 0) {
    return [...withModule].sort((a, b) => (b.module ?? 0) - (a.module ?? 0))[0]!
  }
  return formulas[formulas.length - 1]!
}

export function buildHseCourseImport(
  extract: HseCourseHtmlExtract,
  groupDefaults?: { passingScore?: number },
): HseCourseImportDraft {
  const warnings = [...extract.warnings]
  const selectedFormula = pickFinalFormula(extract.formulas)
  if (extract.formulas.length > 1 && selectedFormula) {
    warnings.push(
      `Найдено ${extract.formulas.length} формул по модулям — для ADSS взята последняя: «${selectedFormula.periodLabel}»`,
    )
  }

  const parsedFormula = selectedFormula
    ? parseHseGradingFormula(selectedFormula.formula)
    : null
  if (parsedFormula) warnings.push(...parsedFormula.warnings)

  const assessments: HseImportedAssessmentFields[] = []
  if (parsedFormula?.valid) {
    for (const term of parsedFormula.terms) {
      const control = findControl(extract, term.title)
      if (!control) {
        warnings.push(`В элементах контроля нет точного соответствия для «${term.title}»`)
      }
      assessments.push({
        title: term.title,
        weightBps: term.weightBps,
        dueDate: null,
        isRequired: true,
        blockingMinScore: control?.mentionsBlocking ? 4 : null,
        defaultEffortMinutes: null,
        sourceNote: control?.description
          ? `HSE: ${control.description.slice(0, 240)}`
          : 'Импорт с карточки курса HSE',
        sourceUrl: extract.sourceUrl,
      })
    }
  }

  const gradingSupported = Boolean(parsedFormula?.valid && assessments.length > 0)
  if (!gradingSupported) {
    warnings.push('grading_supported=false: нет полной линейной формулы под модель ADSS')
  }

  const teacherName = extract.teachers[0] ?? null
  const course: HseImportedCourseFields = {
    title: extract.title ?? 'Без названия',
    courseKey: extract.courseKey,
    term: extract.term ?? selectedFormula?.term ?? 'неизвестно',
    teacherName,
    passingScore: groupDefaults?.passingScore ?? 4,
    gradingSupported,
    gradingNote: selectedFormula
      ? `Формула (${selectedFormula.periodLabel}): ${selectedFormula.formula}`
      : 'Формула на карточке HSE не распознана',
    sourceNote: extract.whenTaught
      ? `Публичная карточка HSE · ${extract.whenTaught}`
      : 'Публичная карточка HSE',
    sourceUrl: extract.sourceUrl,
  }

  return {
    extract,
    selectedFormula,
    parsedFormula,
    course,
    assessments: gradingSupported ? assessments : [],
    importable: Boolean(extract.title && extract.term && (gradingSupported || assessments.length === 0)),
    warnings: [...new Set(warnings)],
  }
}

/** Parse pasted/fetched HSE course HTML into an ADSS import draft. */
export function parseHseCourseImport(
  html: string,
  options?: { sourceUrl?: string | null; passingScore?: number },
): HseCourseImportDraft {
  const extract = parseHseCourseHtml(html, options?.sourceUrl ?? null)
  return buildHseCourseImport(extract, { passingScore: options?.passingScore })
}
