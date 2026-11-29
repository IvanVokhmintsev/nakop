import { describe, expect, it } from 'vitest'
import {
  planningDueDate,
  primaryDeadline,
  type DeadlineLookup,
} from './deadlines'
import type { AssessmentDeadlineLink, Deadline } from './types'

function deadline(partial: Pick<Deadline, 'id' | 'dueDate'> & Partial<Deadline>): Deadline {
  return {
    audience: 'group',
    audienceUserId: null,
    audienceCohortId: null,
    courseId: 'course-1',
    title: partial.title ?? partial.id,
    sourceNote: null,
    sourceUrl: null,
    updatedBy: null,
    updatedAt: '2026-11-28T00:00:00.000Z',
    ...partial,
  }
}

function link(
  assessmentId: string,
  deadlineId: string,
  role: AssessmentDeadlineLink['role'] = 'primary',
): AssessmentDeadlineLink {
  return { assessmentId, deadlineId, role }
}

function lookup(deadlines: Deadline[]): DeadlineLookup {
  return new Map(deadlines.map((item) => [item.id, item]))
}

describe('planningDueDate', () => {
  it('returns null when the assessment has no linked deadlines', () => {
    expect(planningDueDate('a1', [], lookup([]))).toBeNull()
  })

  it('uses the primary deadline when present', () => {
    const deadlines = [
      deadline({ id: 'soft', dueDate: '2026-12-01', title: 'Мягкий' }),
      deadline({ id: 'hard', dueDate: '2026-12-10', title: 'Жёсткий' }),
    ]
    const links = [link('a1', 'soft', 'soft'), link('a1', 'hard', 'primary')]
    expect(planningDueDate('a1', links, lookup(deadlines))).toBe('2026-12-10')
    expect(primaryDeadline('a1', links, lookup(deadlines))?.id).toBe('hard')
  })

  it('falls back to the earliest linked deadline when primary is absent', () => {
    const deadlines = [
      deadline({ id: 'later', dueDate: '2026-12-20' }),
      deadline({ id: 'earlier', dueDate: '2026-12-05' }),
    ]
    const links = [link('a1', 'later', 'info'), link('a1', 'earlier', 'soft')]
    expect(planningDueDate('a1', links, lookup(deadlines))).toBe('2026-12-05')
  })

  it('allows one deadline to serve several assessments', () => {
    const deadlines = [deadline({ id: 'shared', dueDate: '2026-12-04', title: 'Общий срок' })]
    const byId = lookup(deadlines)
    const links = [link('a1', 'shared'), link('a2', 'shared')]
    expect(planningDueDate('a1', links, byId)).toBe('2026-12-04')
    expect(planningDueDate('a2', links, byId)).toBe('2026-12-04')
  })

  it('ignores links for other assessments', () => {
    const deadlines = [deadline({ id: 'other', dueDate: '2026-12-01' })]
    expect(planningDueDate('a1', [link('a2', 'other')], lookup(deadlines))).toBeNull()
  })
})
