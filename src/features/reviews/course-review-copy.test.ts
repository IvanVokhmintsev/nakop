import { describe, expect, it } from 'vitest'
import { summarizeCourseReviews } from '@/domain/course-reviews'
import type { CourseReview } from '@/domain/types'
import { difficultyHeadline, effortHeadline } from './course-review-copy'

function review(partial: Partial<CourseReview> & Pick<CourseReview, 'id'>): CourseReview {
  return {
    authorId: partial.authorId ?? partial.id,
    courseId: 'c1',
    assessmentId: null,
    effortMinutes: null,
    difficulty: null,
    comment: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('course review copy', () => {
  it('uses «нет данных» when empty', () => {
    const summary = summarizeCourseReviews([])
    expect(effortHeadline(summary)).toContain('нет данных')
    expect(difficultyHeadline(summary)).toContain('нет данных')
  })

  it('warns when sparse', () => {
    const summary = summarizeCourseReviews([
      review({ id: '1', effortMinutes: 60, difficulty: 2 }),
    ])
    expect(effortHeadline(summary)).toContain('мало данных')
    expect(difficultyHeadline(summary)).toContain('мало данных')
  })

  it('shows median with source when n ≥ 3', () => {
    const summary = summarizeCourseReviews([
      review({ id: '1', effortMinutes: 60, difficulty: 2 }),
      review({ id: '2', effortMinutes: 120, difficulty: 4 }),
      review({ id: '3', effortMinutes: 180, difficulty: 5 }),
    ])
    expect(effortHeadline(summary)).toMatch(/медиана 2 ч \(n=3/)
    expect(difficultyHeadline(summary)).toMatch(/медиана 4 \/ 5 \(n=3/)
  })
})
