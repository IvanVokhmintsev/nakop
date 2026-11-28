#!/usr/bin/env npx tsx
/**
 * Fetch public HSE course card(s) and print ADSS import preview JSON.
 *
 * Usage:
 *   npm run parse:hse -- https://www.hse.ru/ba/bi/courses/1163603025.html
 *   npm run parse:hse -- --index https://www.hse.ru/ba/bi/courses/
 *
 * Preview only — does not write to the database. Apply via UI «Импорт с карточки HSE».
 */

import { listHseCourseLinks } from '../src/domain/hse-course-html.ts'
import { parseHseCourseImport } from '../src/domain/hse-course-import.ts'

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'ADSS-HSE-parser/0.1 (+local academic import)' },
  })
  if (!response.ok) throw new Error(`HTTP ${response.status} для ${url}`)
  return response.text()
}

async function main() {
  const args = process.argv.slice(2)
  if (args.length === 0) {
    console.error('Укажите URL карточки курса или --index <catalog-url>')
    process.exit(2)
  }

  const urls: string[] = []
  if (args[0] === '--index') {
    const indexUrl = args[1]
    if (!indexUrl) throw new Error('Нужен URL каталога после --index')
    const html = await fetchText(indexUrl)
    urls.push(...listHseCourseLinks(html, new URL(indexUrl).origin))
  } else {
    urls.push(args[0]!)
  }

  const results = []
  for (const url of urls) {
    const html = await fetchText(url)
    const draft = parseHseCourseImport(html, { sourceUrl: url })
    results.push({
      sourceUrl: url,
      importable: draft.importable,
      gradingSupported: draft.course.gradingSupported,
      title: draft.course.title,
      term: draft.course.term,
      modules: draft.course.modules,
      teacherName: draft.course.teacherName,
      formula: draft.selectedFormula?.formula ?? null,
      assessments: draft.assessments.map((item) => ({
        title: item.title,
        weightBps: item.weightBps,
        module: item.module,
        dueDate: item.dueDate,
        blockingMinScore: item.blockingMinScore,
      })),
      warnings: draft.warnings,
    })
  }

  console.log(JSON.stringify(results.length === 1 ? results[0]! : results, null, 2))
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
