/**
 * Parse HSE-style linear grading formulas from public course cards.
 * Example: `0.15 * Аудиторная работа + 0.1 * Групповой проект + 0.5 * Экзамен`
 *
 * weightBps: 1000 = 10%. Supported formulas must map to a single linear sum ≈ 1.0.
 */

export const FULL_WEIGHT_BPS = 10000

export interface ParsedFormulaTerm {
  /** Coefficient in [0, 1], e.g. 0.15 */
  weight: number
  /** Weight in basis points, e.g. 1500 */
  weightBps: number
  title: string
}

export interface ParsedGradingFormula {
  valid: boolean
  terms: ParsedFormulaTerm[]
  totalWeightBps: number
  warnings: string[]
  /** Raw formula text after cleanup */
  raw: string
}

const UNSUPPORTED_TOKEN =
  /\b(max|min|avg|mean|round|floor|ceil|если|when|case|иначе|иначеесли)\b|макс\(|мин\(|средн|округл|О\s*[_=]|Q_\d|H_\d|КР\d*\s*[×x]/iu

/** Split `a + b + c` without breaking titles that contain hyphens. */
function splitTerms(formula: string): string[] {
  return formula
    .split(/\s*\+\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseTerm(part: string): ParsedFormulaTerm | null {
  const match = part.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:\*|×|x|⋅)?\s*(.+)$/iu,
  ) ?? part.match(
    /^(.+?)\s*(?:\*|×|x|⋅)\s*(\d+(?:[.,]\d+)?)$/iu,
  )
  if (!match) return null

  const numericFirst = /^\d/.test(match[1]!)
  const weightRaw = (numericFirst ? match[1]! : match[2]!).replace(',', '.')
  const title = (numericFirst ? match[2]! : match[1]!).trim()
  const weight = Number(weightRaw)
  if (!Number.isFinite(weight) || weight < 0 || weight > 1 || !title) return null
  return {
    weight,
    weightBps: Math.round(weight * FULL_WEIGHT_BPS),
    title,
  }
}

/** Distribute rounding so Σ weightBps === target when coefficients sum ≈ 1. */
export function reconcileWeightBps(
  terms: ParsedFormulaTerm[],
  target = FULL_WEIGHT_BPS,
): ParsedFormulaTerm[] {
  if (terms.length === 0) return terms
  const next = terms.map((term) => ({ ...term }))
  const sum = next.reduce((acc, term) => acc + term.weightBps, 0)
  const delta = target - sum
  if (delta === 0) return next
  // Adjust the largest term so tiny float error does not block grading.
  let index = 0
  for (let i = 1; i < next.length; i += 1) {
    if (next[i]!.weightBps > next[index]!.weightBps) index = i
  }
  next[index] = {
    ...next[index]!,
    weightBps: next[index]!.weightBps + delta,
  }
  return next
}

export function parseHseGradingFormula(input: string): ParsedGradingFormula {
  const raw = input.replace(/\s+/g, ' ').trim()
  const warnings: string[] = []
  if (!raw) {
    return { valid: false, terms: [], totalWeightBps: 0, warnings: ['Пустая формула'], raw }
  }
  if (UNSUPPORTED_TOKEN.test(raw)) {
    return {
      valid: false,
      terms: [],
      totalWeightBps: 0,
      warnings: ['Формула содержит конструкции, неподдерживаемые линейной моделью ADSS'],
      raw,
    }
  }

  const parts = splitTerms(raw)
  const parsed: ParsedFormulaTerm[] = []
  for (const part of parts) {
    const term = parseTerm(part)
    if (!term) {
      return {
        valid: false,
        terms: [],
        totalWeightBps: 0,
        warnings: [`Не удалось разобрать слагаемое: «${part}»`],
        raw,
      }
    }
    parsed.push(term)
  }

  const weightSum = parsed.reduce((acc, term) => acc + term.weight, 0)
  if (Math.abs(weightSum - 1) > 0.02) {
    warnings.push(`Сумма коэффициентов ${weightSum.toFixed(3)} ≠ 1 — формула неполная или нелинейная`)
  }

  const reconciled =
    Math.abs(weightSum - 1) <= 0.02 ? reconcileWeightBps(parsed) : parsed
  const totalWeightBps = reconciled.reduce((acc, term) => acc + term.weightBps, 0)
  const valid = totalWeightBps === FULL_WEIGHT_BPS && warnings.every((w) => !w.includes('≠ 1'))

  if (totalWeightBps !== FULL_WEIGHT_BPS) {
    warnings.push(`Сумма весов ${totalWeightBps} bps ≠ ${FULL_WEIGHT_BPS}`)
  }

  return { valid, terms: reconciled, totalWeightBps, warnings, raw }
}
