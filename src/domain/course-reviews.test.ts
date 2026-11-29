import { describe, expect, it } from 'vitest'
import type { CourseReview } from './types'
import {
  DIFFICULTY_MAX,
  DIFFICULTY_MIN,
  medianNumber,
  summarizeCourseReviews,
} from './course-reviews'

function review(
  partial: Partial<CourseReview> & Pick<CourseReview, 'id' | 'authorId'>,
): CourseReview {
  return {
    courseId: 'course-1',
    assessmentId: null,
    effortMinutes: null,
    difficulty: null,
    comment: null,
    createdAt: '2026-09-01T00:00:00.000Z',
    ...partial,
  }
}

describe('medianNumber', () => {
  it('returns null for an empty list', () => {
    expect(medianNumber([])).toBeNull()
  })

  it('returns the middle value for an odd-sized sorted sample', () => {
    expect(medianNumber([3, 1, 2])).toBe(2)
  })

  it('averages the two middle values for an even-sized sample', () => {
    expect(medianNumber([10, 40, 20, 30])).toBe(25)
  })
})

describe('summarizeCourseReviews', () => {
  it('reports no data when there are no reviews', () => {
    expect(summarizeCourseReviews([])).toEqual({
      count: 0,
      effort: { status: 'none', n: 0, medianMinutes: null },
      difficulty: { status: 'none', n: 0, median: null },
    })
  })

  it('marks 1–2 reviews as sparse and does not claim a reliable median', () => {
    const rows = [
      review({ id: 'r1', authorId: 'a', effortMinutes: 120, difficulty: 4 }),
      review({ id: 'r2', authorId: 'b', effortMinutes: 180, difficulty: 5 }),
    ]
    const summary = summarizeCourseReviews(rows)
    expect(summary.count).toBe(2)
    expect(summary.effort).toEqual({ status: 'sparse', n: 2, medianMinutes: 150 })
    expect(summary.difficulty).toEqual({ status: 'sparse', n: 2, median: 4.5 })
  })

  it('reports median effort and difficulty when n ≥ 3 for that signal', () => {
    const rows = [
      review({ id: 'r1', authorId: 'a', effortMinutes: 90, difficulty: 2 }),
      review({ id: 'r2', authorId: 'b', effortMinutes: 150, difficulty: 4 }),
      review({ id: 'r3', authorId: 'c', effortMinutes: 210, difficulty: 5 }),
      review({ id: 'r4', authorId: 'd', effortMinutes: null, difficulty: null }),
    ]
    const summary = summarizeCourseReviews(rows)
    expect(summary.count).toBe(4)
    expect(summary.effort).toEqual({ status: 'median', n: 3, medianMinutes: 150 })
    expect(summary.difficulty).toEqual({ status: 'median', n: 3, median: 4 })
  })

  it('treats missing effort and difficulty independently', () => {
    const rows = [
      review({ id: 'r1', authorId: 'a', effortMinutes: 60, difficulty: null }),
      review({ id: 'r2', authorId: 'b', effortMinutes: 90, difficulty: null }),
      review({ id: 'r3', authorId: 'c', effortMinutes: 120, difficulty: 3 }),
    ]
    const summary = summarizeCourseReviews(rows)
    expect(summary.effort.status).toBe('median')
    expect(summary.difficulty).toEqual({ status: 'sparse', n: 1, median: 3 })
  })

  it('keeps difficulty bounds for UI validation helpers', () => {
    expect(DIFFICULTY_MIN).toBe(1)
    expect(DIFFICULTY_MAX).toBe(5)
  })
})
