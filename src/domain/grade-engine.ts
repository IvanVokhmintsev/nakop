import type {
  AssessmentInput,
  GradeSummary,
  PassStatus,
  TargetStatus,
} from './types'
import { isFiniteScore } from './validation'

const EPS = 1e-8
const FULL_WEIGHT_BPS = 10000

function weightFraction(weightBps: number): number {
  return weightBps / FULL_WEIGHT_BPS
}

function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPS
}

function hasConfirmedScore(item: AssessmentInput): boolean {
  return (
    (item.status === 'graded' || item.status === 'missed') &&
    item.actualScore !== null &&
    isFiniteScore(item.actualScore)
  )
}

function invalidScore(item: AssessmentInput): boolean {
  if (item.actualScore !== null && !isFiniteScore(item.actualScore)) return true
  if (item.expectedScore !== null && !isFiniteScore(item.expectedScore)) return true
  if (item.status === 'graded' && item.actualScore === null) return true
  if (item.status === 'missed' && item.actualScore !== null && !nearlyEqual(item.actualScore, 0)) {
    return true
  }
  return false
}

export function sumWeightBps(items: Array<{ weightBps: number }>): number {
  return items.reduce((sum, item) => sum + item.weightBps, 0)
}

export function weightsAreComplete(items: Array<{ weightBps: number }>): boolean {
  return sumWeightBps(items) === FULL_WEIGHT_BPS
}

/**
 * Pure Grade Engine. Missing / unevaluated work is never treated as zero.
 * Unsupported or incomplete formulas yield valid=false without numeric conclusions.
 */
export function computeGradeSummary(input: {
  assessments: AssessmentInput[]
  passingScore: number
  targetScore: number | null
  gradingSupported: boolean
}): GradeSummary {
  const warnings: string[] = []
  const blockingIssues: string[] = []
  const requiredScoreByAssessment: Record<string, number | null> = {}

  const empty = (extraWarnings: string[] = []): GradeSummary => ({
    valid: false,
    warnings: [...warnings, ...extraWarnings],
    knownContribution: null,
    minPossible: null,
    maxPossible: null,
    remainingWeight: null,
    requiredAverageForTarget: null,
    scenarioGrade: null,
    scenarioComplete: false,
    passStatus: 'unknown',
    targetStatus: 'unknown',
    blockingIssues,
    requiredScoreByAssessment,
  })

  if (!input.gradingSupported) {
    return empty([
      'Формула оценивания помечена как неподдерживаемая. Числовой итог и академический риск не рассчитываются.',
    ])
  }

  if (!Number.isFinite(input.passingScore) || input.passingScore < 0 || input.passingScore > 10) {
    return empty(['Некорректный проходной балл курса.'])
  }

  if (
    input.targetScore !== null &&
    (!Number.isFinite(input.targetScore) || input.targetScore < 0 || input.targetScore > 10)
  ) {
    return empty(['Некорректная целевая оценка.'])
  }

  const totalWeight = sumWeightBps(input.assessments)
  if (totalWeight !== FULL_WEIGHT_BPS) {
    return empty([
      `Сумма весов ${totalWeight / 100}% ≠ 100%. Итоговый расчёт заблокирован до исправления формулы.`,
    ])
  }

  for (const item of input.assessments) {
    if (item.weightBps < 0 || item.weightBps > FULL_WEIGHT_BPS) {
      return empty([`Некорректный вес у «${item.title}».`])
    }
    if (invalidScore(item)) {
      return empty([`Некорректный балл у «${item.title}».`])
    }
    if (item.status === 'missed' && item.actualScore === null) {
      warnings.push(
        `Пропуск «${item.title}» подтверждён без явного 0 — для расчёта используется 0 только после подтверждения студентом.`,
      )
    }
  }

  // Missed without explicit score still counts as confirmed 0 once status is missed
  // (student confirmed miss). Treat as actual 0 for contribution.
  const effectiveKnown = input.assessments.filter(
    (item) =>
      item.status === 'missed' ||
      (item.status === 'graded' && item.actualScore !== null && isFiniteScore(item.actualScore)),
  )

  let knownContribution = 0
  for (const item of effectiveKnown) {
    const score =
      item.status === 'missed'
        ? item.actualScore !== null && isFiniteScore(item.actualScore)
          ? item.actualScore
          : 0
        : (item.actualScore as number)
    knownContribution += weightFraction(item.weightBps) * score
  }

  // Rebuild unknown excluding effective known
  const knownIds = new Set(effectiveKnown.map((item) => item.id))
  const remaining = input.assessments.filter((item) => !knownIds.has(item.id))
  const remainingWeight = remaining.reduce((sum, item) => sum + weightFraction(item.weightBps), 0)

  const minPossible = knownContribution
  const maxPossible = knownContribution + 10 * remainingWeight

  let requiredAverageForTarget: number | null = null
  let targetStatus: TargetStatus = 'unknown'

  if (input.targetScore === null) {
    targetStatus = 'unknown'
  } else if (remainingWeight <= EPS) {
    requiredAverageForTarget = null
    targetStatus =
      knownContribution + EPS >= input.targetScore ? 'reached_by_known' : 'impossible'
  } else {
    requiredAverageForTarget = (input.targetScore - knownContribution) / remainingWeight
    if (requiredAverageForTarget <= EPS) {
      targetStatus = 'reached_by_known'
    } else if (requiredAverageForTarget > 10 + EPS) {
      targetStatus = 'impossible'
    } else {
      targetStatus = 'feasible'
    }
  }

  let scenarioComplete = remaining.every(
    (item) => item.expectedScore !== null && isFiniteScore(item.expectedScore),
  )
  // Zero-weight remaining items without expected score do not block scenario
  if (!scenarioComplete) {
    scenarioComplete = remaining.every(
      (item) =>
        item.weightBps === 0 ||
        (item.expectedScore !== null && isFiniteScore(item.expectedScore)),
    )
  }

  let scenarioGrade: number | null = null
  if (scenarioComplete) {
    scenarioGrade =
      knownContribution +
      remaining.reduce((sum, item) => {
        const expected = item.expectedScore ?? 0
        return sum + weightFraction(item.weightBps) * expected
      }, 0)
  } else if (remaining.length > 0) {
    warnings.push(
      'Точечный сценарный прогноз недоступен: не для всех неизвестных элементов задан ожидаемый балл.',
    )
  }

  // Per-assessment required scores when other unknowns have scenario scores
  for (const item of remaining) {
    if (input.targetScore === null || item.weightBps === 0) {
      requiredScoreByAssessment[item.id] = null
      continue
    }
    const othersHaveScenario = remaining
      .filter((other) => other.id !== item.id)
      .every(
        (other) =>
          other.weightBps === 0 ||
          (other.expectedScore !== null && isFiniteScore(other.expectedScore)),
      )
    if (!othersHaveScenario) {
      requiredScoreByAssessment[item.id] = null
      continue
    }
    const othersContribution = remaining
      .filter((other) => other.id !== item.id)
      .reduce((sum, other) => {
        const expected = other.expectedScore ?? 0
        return sum + weightFraction(other.weightBps) * expected
      }, 0)
    let required =
      (input.targetScore - knownContribution - othersContribution) /
      weightFraction(item.weightBps)
    if (item.blockingMinScore !== null) {
      required = Math.max(required, item.blockingMinScore)
    }
    requiredScoreByAssessment[item.id] = required
  }

  // Blocking / required analysis
  for (const item of input.assessments) {
    if (item.blockingMinScore !== null && hasConfirmedScore(item)) {
      const score =
        item.status === 'missed'
          ? item.actualScore ?? 0
          : (item.actualScore as number)
      if (score + EPS < item.blockingMinScore) {
        blockingIssues.push(
          `Блокирующий элемент «${item.title}»: факт ${score} < минимума ${item.blockingMinScore}.`,
        )
      }
    }
    if (item.status === 'missed' && item.isRequired) {
      blockingIssues.push(
        `Обязательный элемент «${item.title}» подтверждён как пропущенный.`,
      )
    }
  }

  const openRequired = remaining.filter((item) => item.isRequired)
  const openBlockingRisk = remaining.filter(
    (item) =>
      item.blockingMinScore !== null &&
      item.expectedScore !== null &&
      item.expectedScore + EPS < item.blockingMinScore,
  )

  let passStatus: PassStatus = 'uncertain'

  if (blockingIssues.length > 0 || maxPossible + EPS < input.passingScore) {
    passStatus = 'confirmed_failure'
  } else if (
    knownContribution + EPS >= input.passingScore &&
    openRequired.length === 0 &&
    input.assessments
      .filter((item) => item.blockingMinScore !== null)
      .every((item) => {
        if (!hasConfirmedScore(item) && item.status !== 'missed') return false
        const score =
          item.status === 'missed'
            ? item.actualScore ?? 0
            : (item.actualScore as number)
        return score + EPS >= (item.blockingMinScore as number)
      })
  ) {
    passStatus = 'pass_secured'
  } else if (
    (scenarioGrade !== null && scenarioGrade + EPS < input.passingScore) ||
    openBlockingRisk.length > 0
  ) {
    passStatus = 'at_risk'
    for (const item of openBlockingRisk) {
      blockingIssues.push(
        `Ожидаемый балл по блокирующему «${item.title}» ниже минимума ${item.blockingMinScore}.`,
      )
    }
  } else {
    passStatus = 'uncertain'
    for (const item of openRequired) {
      blockingIssues.push(
        `Обязательный элемент «${item.title}» ещё не закрыт (не считается проваленным автоматически).`,
      )
    }
  }

  return {
    valid: true,
    warnings,
    knownContribution,
    minPossible,
    maxPossible,
    remainingWeight,
    requiredAverageForTarget,
    scenarioGrade,
    scenarioComplete,
    passStatus,
    targetStatus,
    blockingIssues,
    requiredScoreByAssessment,
  }
}

/** Fill expected scores for scenario UX — never an AI prediction. */
export function applyUniformScenario(
  assessments: AssessmentInput[],
  score: number,
): AssessmentInput[] {
  if (!isFiniteScore(score)) return assessments
  return assessments.map((item) => {
    if (hasConfirmedScore(item) || item.status === 'missed') return item
    if (item.expectedScore !== null) return item
    return { ...item, expectedScore: score }
  })
}

export function isAssessmentNecessaryForThreshold(input: {
  maxPossible: number
  maxGain: number
  threshold: number
}): boolean {
  return (
    input.maxPossible + EPS >= input.threshold &&
    input.maxPossible - input.maxGain + EPS < input.threshold
  )
}
