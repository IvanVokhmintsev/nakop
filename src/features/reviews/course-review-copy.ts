import type { CourseReviewSummary, ReviewSignalStatus } from '@/domain/course-reviews'
import {
  formatDifficulty,
  formatEffortMinutes,
} from '@/domain/course-reviews'

export function effortHeadline(summary: CourseReviewSummary): string {
  return signalHeadline('трудозатрат', summary.effort.status, summary.effort.n, () => {
    const minutes = summary.effort.medianMinutes
    if (minutes === null) return 'нет числовых оценок'
    return `медиана ${formatEffortMinutes(minutes)} (n=${summary.effort.n}, отзывы группы)`
  })
}

export function difficultyHeadline(summary: CourseReviewSummary): string {
  return signalHeadline('сложности', summary.difficulty.status, summary.difficulty.n, () => {
    const value = summary.difficulty.median
    if (value === null) return 'нет числовых оценок'
    return `медиана ${formatDifficulty(value)} (n=${summary.difficulty.n}, отзывы группы)`
  })
}

function signalHeadline(
  label: string,
  status: ReviewSignalStatus,
  n: number,
  medianText: () => string,
): string {
  if (status === 'none') return `Оценка ${label}: нет данных`
  if (status === 'sparse') {
    return `Оценка ${label}: мало данных (n=${n}) — не считать прогнозом`
  }
  return `Оценка ${label}: ${medianText()}`
}
