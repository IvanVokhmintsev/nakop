/**
 * Extract structured fields from a public HSE course card HTML
 * (`https://www.hse.ru/.../courses/<id>.html`).
 */

export interface HseControlElement {
  title: string
  description: string
  /** True when description mentions a blocking score. */
  mentionsBlocking: boolean
}

export interface HseIntermediateFormula {
  /** e.g. `2026/2027 2nd module` */
  periodLabel: string
  /** Academic year if present, e.g. `2026/2027` */
  term: string | null
  /** Module number 1..4 when parsed from label */
  module: number | null
  formula: string
}

export interface HseCourseHtmlExtract {
  title: string | null
  courseKey: string | null
  sourceUrl: string | null
  term: string | null
  whenTaught: string | null
  teachers: string[]
  controls: HseControlElement[]
  formulas: HseIntermediateFormula[]
  warnings: string[]
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
}

function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function firstMatch(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern)
  return match?.[1] ? stripTags(match[1]) : null
}

function parsePeriod(label: string): Pick<HseIntermediateFormula, 'term' | 'module'> {
  const termMatch = label.match(/(\d{4}\/\d{4})/)
  const moduleMatch = label.match(/(\d)(?:st|nd|rd|th)?\s*module/i)
    ?? label.match(/(\d)\s*модул/i)
  return {
    term: termMatch?.[1] ?? null,
    module: moduleMatch ? Number(moduleMatch[1]) : null,
  }
}

export function extractCourseKeyFromUrl(url: string): string | null {
  const match = url.match(/\/courses\/(\d+)(?:\.html)?/i)
  return match ? `hse-${match[1]}` : null
}

export function parseHseCourseHtml(html: string, sourceUrl?: string | null): HseCourseHtmlExtract {
  const warnings: string[] = []
  const title =
    firstMatch(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i)
    ?? firstMatch(html, /<title>([^<]+?)\s+\d{4}/i)

  const whenTaught = firstMatch(
    html,
    /Когда читается:<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i,
  )

  const teachers = [...html.matchAll(
    /b-peoples__person[\s\S]*?<span[^>]*class="[^"]*link[^"]*"[^>]*>([\s\S]*?)<\/span>/gi,
  )].map((match) => stripTags(match[1] ?? '')).filter(Boolean)

  const controls: HseControlElement[] = [...html.matchAll(
    /<li class="[^"]*pud__list-item_controls[^"]*">([\s\S]*?)<\/li>/gi,
  )].map((match) => {
    const chunk = match[1] ?? ''
    const controlTitle = firstMatch(chunk, /<span>([\s\S]*?)<\/span>/i) ?? ''
    const description = firstMatch(chunk, /class="grey i">([\s\S]*?)<\/div>/i) ?? ''
    const iconTitle = firstMatch(chunk, /<title>([\s\S]*?)<\/title>/i) ?? ''
    return {
      title: controlTitle,
      description,
      mentionsBlocking:
        /(^|[^\wа-я])блокир/i.test(description)
        || /(^|[^\wа-я])блокирующ/i.test(iconTitle),
    }
  }).filter((item) => item.title)

  const formulas: HseIntermediateFormula[] = [...html.matchAll(
    /<li class="[^"]*pud__list-item_intermediate_certification[^"]*">([\s\S]*?)<\/li>/gi,
  )].map((match) => {
    const chunk = match[1] ?? ''
    const periodLabel = firstMatch(chunk, /<span>([\s\S]*?)<\/span>/i) ?? ''
    const formula = firstMatch(chunk, /class="grey i">([\s\S]*?)<\/div>/i) ?? ''
    return { periodLabel, formula, ...parsePeriod(periodLabel) }
  }).filter((item) => item.formula)

  if (controls.length === 0) warnings.push('Не найдены элементы контроля')
  if (formulas.length === 0) warnings.push('Не найдена промежуточная аттестация / формула')

  const termFromFormula = formulas.map((item) => item.term).find(Boolean) ?? null
  const termFromTitle = firstMatch(html, /(\d{4}\/\d{4})\s*Учебный год/i)
  const courseKey = sourceUrl ? extractCourseKeyFromUrl(sourceUrl) : extractCourseKeyFromUrl(
    firstMatch(html, /canonical" href="([^"]+)"/i) ?? '',
  )

  return {
    title,
    courseKey,
    sourceUrl: sourceUrl ?? null,
    term: termFromFormula ?? termFromTitle,
    whenTaught,
    teachers,
    controls,
    formulas,
    warnings,
  }
}

export function listHseCourseLinks(indexHtml: string, baseOrigin = 'https://www.hse.ru'): string[] {
  const found = new Set<string>()
  for (const match of indexHtml.matchAll(/href="([^"]*\/ba\/bi\/courses\/\d+\.html)"/gi)) {
    const href = match[1]!
    const url = href.startsWith('http') ? href : new URL(href, baseOrigin).toString()
    found.add(url.split('#')[0]!)
  }
  return [...found].sort()
}
