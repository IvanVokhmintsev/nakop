import type { CourseReview } from './types'

/** SPEC §4: difficulty 1..5. */
export const DIFFICULTY_MIN = 1
export const DIFFICULTY_MAX = 5

/** UC-05: n ≥ 3 before treating the median as a usable group signal. */
export const REVIEW_MEDIAN_MIN_N = 3

export type ReviewSignalStatus = 'none' | 'sparse' | 'median'

export interface ReviewEffortSignal {
  status: ReviewSignalStatus
  /** Reviews that include effortMinutes. */
  n: number
  medianMinutes: number | null
}

export interface ReviewDifficultySignal {
  status: ReviewSignalStatus
  /** Reviews that include difficulty. */
  n: number
  median: number | null
}

export interface CourseReviewSummary {
  count: number
  effort: ReviewEffortSignal
  difficulty: ReviewDifficultySignal
}

/** Median of a numeric sample; null when empty. Even length → mean of two middle values. */
export function medianNumber(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]!
  return (sorted[mid - 1]! + sorted[mid]!) / 2
}

function signalStatus(n: number): ReviewSignalStatus {
  if (n <= 0) return 'none'
  if (n < REVIEW_MEDIAN_MIN_N) return 'sparse'
  return 'median'
}

function effortSignal(reviews: CourseReview[]): ReviewEffortSignal {
  const values = reviews
    .map((row) => row.effortMinutes)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  return {
    status: signalStatus(values.length),
    n: values.length,
    medianMinutes: medianNumber(values),
  }
}

function difficultySignal(reviews: CourseReview[]): ReviewDifficultySignal {
  const values = reviews
    .map((row) => row.difficulty)
    .filter(
      (value): value is number =>
        typeof value === 'number'
        && Number.isFinite(value)
        && value >= DIFFICULTY_MIN
        && value <= DIFFICULTY_MAX,
    )
  return {
    status: signalStatus(values.length),
    n: values.length,
    median: medianNumber(values),
  }
}

/**
 * Aggregate in-group reviews for UC-05.
 * Does not invent a magic difficulty score; effort and difficulty stay separate.
 */
export function summarizeCourseReviews(reviews: CourseReview[]): CourseReviewSummary {
  return {
    count: reviews.length,
    effort: effortSignal(reviews),
    difficulty: difficultySignal(reviews),
  }
}

export function formatEffortMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} мин`
  const hours = minutes / 60
  const rounded = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(/\.0$/, '')
  return `${rounded} ч`
}

export function formatDifficulty(value: number): string {
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '')
  return `${rounded} / ${DIFFICULTY_MAX}`
}
