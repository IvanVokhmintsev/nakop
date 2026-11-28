import { describe, expect, it } from 'vitest'
import { listHseCourseLinks, parseHseCourseHtml } from './hse-course-html'
import { parseHseGradingFormula } from './hse-grading-formula'
import { parseHseCourseImport } from './hse-course-import'
import { hseDiscreteMathSnippet, hseMicroeconomicsSnippet } from './fixtures/hse-snippets'

describe('parseHseGradingFormula', () => {
  it('parses microeconomics linear formula into 10000 bps', () => {
    const parsed = parseHseGradingFormula(
      '0.15 * Аудиторная работа + 0.1 * Групповой проект + 0.25 * Промежуточная контрольная работа + 0.5 * Экзамен',
    )
    expect(parsed.valid).toBe(true)
    expect(parsed.totalWeightBps).toBe(10000)
    expect(parsed.terms.map((term) => [term.title, term.weightBps])).toEqual([
      ['Аудиторная работа', 1500],
      ['Групповой проект', 1000],
      ['Промежуточная контрольная работа', 2500],
      ['Экзамен', 5000],
    ])
  })

  it('rejects symbolic non-linear formulas', () => {
    const parsed = parseHseGradingFormula(
      'О_итог = 0.1 * H_1 + 0.2 * Q_1 + 0.1 * H_2',
    )
    expect(parsed.valid).toBe(false)
    expect(parsed.terms).toEqual([])
  })
})

describe('parseHseCourseImport', () => {
  it('imports microeconomics card with supported grading', () => {
    const draft = parseHseCourseImport(hseMicroeconomicsSnippet, {
      sourceUrl: 'https://www.hse.ru/ba/bi/courses/1163603025.html',
    })
    expect(draft.course.title).toBe('Микроэкономика')
    expect(draft.course.courseKey).toBe('hse-1163603025')
    expect(draft.course.term).toBe('2026/2027')
    expect(draft.course.modules).toEqual([1, 2])
    expect(draft.course.teacherName).toBe('Аносова Анна Витальевна')
    expect(draft.course.gradingSupported).toBe(true)
    expect(draft.importable).toBe(true)
    expect(draft.assessments).toHaveLength(4)
    expect(draft.assessments.reduce((sum, item) => sum + item.weightBps, 0)).toBe(10000)
    expect(draft.assessments.find((item) => item.title === 'Экзамен')).toMatchObject({
      module: 2,
      dueDate: '2026-12-30',
    })
    expect(draft.course.sourceUrl).toContain('1163603025')
  })

  it('picks the latest module formula for multi-module discrete math', () => {
    const draft = parseHseCourseImport(hseDiscreteMathSnippet, {
      sourceUrl: 'https://www.hse.ru/ba/bi/courses/1163601856.html',
    })
    expect(draft.course.title).toBe('Дискретная математика')
    expect(draft.selectedFormula?.module).toBe(3)
    expect(draft.course.gradingSupported).toBe(true)
    expect(draft.extract.controls).toHaveLength(5)
    expect(draft.assessments.map((item) => item.title)).toEqual([
      'Контрольная работа -3',
      'экзамен',
      'Контрольная работа - 2',
      'Аудиторная оценка',
      'Контрольная работа - 1',
    ])
    expect(draft.warnings.some((item) => item.includes('формул по модулям'))).toBe(true)
    expect(draft.warnings.some((item) => item.includes('нет точного соответствия'))).toBe(false)
  })
})

describe('listHseCourseLinks', () => {
  it('collects unique course card URLs from an index page', () => {
    const html = `
      <a href="https://www.hse.ru/ba/bi/courses/1163603025.html">Микро</a>
      <a href="/ba/bi/courses/1163601856.html">Дискретная</a>
      <a href="https://www.hse.ru/ba/bi/courses/1163603025.html">dup</a>
    `
    expect(listHseCourseLinks(html)).toEqual([
      'https://www.hse.ru/ba/bi/courses/1163601856.html',
      'https://www.hse.ru/ba/bi/courses/1163603025.html',
    ])
  })
})

describe('parseHseCourseHtml', () => {
  it('extracts control titles from the microeconomics snippet', () => {
    const extract = parseHseCourseHtml(hseMicroeconomicsSnippet)
    expect(extract.controls.map((item) => item.title)).toEqual([
      'Аудиторная работа',
      'Групповой проект',
      'Промежуточная контрольная работа',
      'Экзамен',
    ])
  })
})
