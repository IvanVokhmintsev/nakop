/**
 * Deadlines are first-class calendar entities, separate from graded control items.
 * An assessment may have 0..N deadlines; a deadline may cover 0..N assessments.
 * Planner uses the primary link when present, otherwise the earliest linked date.
 */
import type { AssessmentDeadlineLink, Deadline } from './types'

export type DeadlineLookup = ReadonlyMap<string, Deadline>

export function indexDeadlines(deadlines: readonly Deadline[]): DeadlineLookup {
  return new Map(deadlines.map((item) => [item.id, item]))
}

export function linksForAssessment(
  links: readonly AssessmentDeadlineLink[],
  assessmentId: string,
): AssessmentDeadlineLink[] {
  return links.filter((link) => link.assessmentId === assessmentId)
}

function linkedDeadlines(
  assessmentId: string,
  links: readonly AssessmentDeadlineLink[],
  deadlinesById: DeadlineLookup,
): Deadline[] {
  const result: Deadline[] = []
  for (const link of linksForAssessment(links, assessmentId)) {
    const deadline = deadlinesById.get(link.deadlineId)
    if (deadline) result.push(deadline)
  }
  return result
}

/** Primary planning deadline row, if the assessment has a primary link. */
export function primaryDeadline(
  assessmentId: string,
  links: readonly AssessmentDeadlineLink[],
  deadlinesById: DeadlineLookup,
): Deadline | null {
  const primaryLinks = linksForAssessment(links, assessmentId).filter((link) => link.role === 'primary')
  let best: Deadline | null = null
  for (const link of primaryLinks) {
    const deadline = deadlinesById.get(link.deadlineId)
    if (!deadline) continue
    if (best === null || deadline.dueDate < best.dueDate ||
      (deadline.dueDate === best.dueDate && deadline.id < best.id)) {
      best = deadline
    }
  }
  return best
}

/**
 * Effective due date for planner / feasibility.
 * Prefer primary; otherwise earliest linked deadline; null = unknown (not infinite).
 */
export function planningDueDate(
  assessmentId: string,
  links: readonly AssessmentDeadlineLink[],
  deadlinesById: DeadlineLookup,
): string | null {
  const primary = primaryDeadline(assessmentId, links, deadlinesById)
  if (primary) return primary.dueDate

  let earliest: string | null = null
  for (const deadline of linkedDeadlines(assessmentId, links, deadlinesById)) {
    if (earliest === null || deadline.dueDate < earliest) earliest = deadline.dueDate
  }
  return earliest
}
