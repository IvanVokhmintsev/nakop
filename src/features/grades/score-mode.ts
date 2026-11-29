import type { AssessmentStatus, UserAssessmentState } from '@/domain/types'
import { isFiniteScore } from '@/domain/validation'

export interface AssessmentDraft {
  assessmentId: string
  status: AssessmentStatus
  actualScore: number | null
  expectedScore: number | null
}

/** UI collapses domain statuses into two student-facing modes. */
export type ScoreMode = 'planned' | 'actual'

export const SCORE_MODE_LABELS: Record<ScoreMode, string> = {
  planned: 'планируемая оценка',
  actual: 'сдано',
}

export function scoreModeFromState(
  state: Pick<UserAssessmentState, 'status'> | AssessmentDraft | undefined,
): ScoreMode {
  if (!state) return 'planned'
  return state.status === 'graded' || state.status === 'missed' ? 'actual' : 'planned'
}

export function scoreValueFromState(
  state: Pick<UserAssessmentState, 'status' | 'actualScore' | 'expectedScore'> | undefined,
  draft?: AssessmentDraft,
): string {
  const source = draft ?? state
  if (!source) return ''
  if (source.status === 'graded' || source.status === 'missed') {
    return source.actualScore === null || source.actualScore === undefined
      ? ''
      : String(source.actualScore)
  }
  return source.expectedScore === null || source.expectedScore === undefined
    ? ''
    : String(source.expectedScore)
}

export function draftFromScoreMode(
  assessmentId: string,
  mode: ScoreMode,
  rawScore: string,
): AssessmentDraft {
  const trimmed = rawScore.trim()
  const parsed = trimmed === '' ? null : Number(trimmed)
  const score = parsed !== null && Number.isFinite(parsed) ? parsed : null

  if (mode === 'actual') {
    return {
      assessmentId,
      status: 'graded',
      actualScore: score,
      expectedScore: null,
    }
  }
  return {
    assessmentId,
    status: 'pending',
    actualScore: null,
    expectedScore: score,
  }
}

/** Null means the draft is incomplete for persistence (e.g. сдано without a score). */
export function persistableFromDraft(
  draft: AssessmentDraft,
  previous?: UserAssessmentState,
): Omit<UserAssessmentState, 'userId' | 'updatedAt'> | null {
  if (draft.status === 'graded') {
    if (draft.actualScore === null || !isFiniteScore(draft.actualScore)) return null
    return {
      assessmentId: draft.assessmentId,
      status: 'graded' satisfies AssessmentStatus,
      actualScore: draft.actualScore,
      expectedScore: null,
      remainingMinutes: previous?.remainingMinutes ?? null,
      effortMinutesOverride: previous?.effortMinutesOverride ?? null,
    }
  }

  if (draft.expectedScore !== null && !isFiniteScore(draft.expectedScore)) return null

  return {
    assessmentId: draft.assessmentId,
    status: 'pending',
    actualScore: null,
    expectedScore: draft.expectedScore,
    remainingMinutes: previous?.remainingMinutes ?? null,
    effortMinutesOverride: previous?.effortMinutesOverride ?? null,
  }
}

export function draftsEqual(a: AssessmentDraft, b: AssessmentDraft): boolean {
  return (
    a.assessmentId === b.assessmentId &&
    a.status === b.status &&
    a.actualScore === b.actualScore &&
    a.expectedScore === b.expectedScore
  )
}

export function formatWeightFraction(weightBps: number): string {
  const value = weightBps / 10000
  return value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}
