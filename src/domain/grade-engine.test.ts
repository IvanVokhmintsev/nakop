import { describe, expect, it } from 'vitest'
import { computeGradeSummary } from './grade-engine'
import type { AssessmentInput } from './types'

/** SPEC §7.3 synthetic fixture */
function fixture(overrides: Partial<Record<string, Partial<AssessmentInput>>> = {}): AssessmentInput[] {
  const base: AssessmentInput[] = [
    {
      id: 'quiz',
      title: 'Контрольная',
      weightBps: 3000,
      isRequired: false,
      blockingMinScore: null,
      status: 'graded',
      actualScore: 8,
      expectedScore: null,
    },
    {
      id: 'project',
      title: 'Проект',
      weightBps: 3000,
      isRequired: false,
      blockingMinScore: null,
      status: 'pending',
      actualScore: null,
      expectedScore: null,
    },
    {
      id: 'exam',
      title: 'Экзамен',
      weightBps: 4000,
      isRequired: true,
      blockingMinScore: 4,
      status: 'pending',
      actualScore: null,
      expectedScore: null,
    },
  ]
  return base.map((item) => ({ ...item, ...overrides[item.id] }))
}

describe('Grade Engine — SPEC §7.3', () => {
  it('computes known contribution, range and required average', () => {
    const summary = computeGradeSummary({
      assessments: fixture(),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    expect(summary.valid).toBe(true)
    expect(summary.knownContribution).toBeCloseTo(2.4, 8)
    expect(summary.minPossible).toBeCloseTo(2.4, 8)
    expect(summary.maxPossible).toBeCloseTo(9.4, 8)
    expect(summary.requiredAverageForTarget).toBeCloseTo(6.57142857, 5)
    expect(summary.targetStatus).toBe('feasible')
  })

  it('treats null score as unknown, not zero', () => {
    const withNull = computeGradeSummary({
      assessments: fixture(),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    const withZero = computeGradeSummary({
      assessments: fixture({
        project: { status: 'graded', actualScore: 0 },
      }),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    expect(withNull.knownContribution).toBeCloseTo(2.4, 8)
    expect(withZero.knownContribution).toBeCloseTo(2.4, 8)
    expect(withZero.maxPossible).toBeCloseTo(6.4, 8)
    expect(withNull.maxPossible).not.toBeCloseTo(withZero.maxPossible!, 8)
  })

  it('scenario 7+7 => 7.3 and exam required 6.25 when project expected 7', () => {
    const summary = computeGradeSummary({
      assessments: fixture({
        project: { expectedScore: 7 },
        exam: { expectedScore: 7 },
      }),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    expect(summary.scenarioGrade).toBeCloseTo(7.3, 8)
    expect(summary.requiredScoreByAssessment.exam).toBeCloseTo(6.25, 8)
  })

  it('blocking exam below min fails even if weighted total could pass', () => {
    const summary = computeGradeSummary({
      assessments: fixture({
        project: { status: 'graded', actualScore: 10 },
        exam: { status: 'graded', actualScore: 3 },
      }),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    expect(summary.knownContribution).toBeGreaterThan(4)
    expect(summary.passStatus).toBe('confirmed_failure')
  })

  it('blocks calculation when weights != 100%', () => {
    const summary = computeGradeSummary({
      assessments: fixture({ quiz: { weightBps: 2000 } }),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: true,
    })
    expect(summary.valid).toBe(false)
    expect(summary.knownContribution).toBeNull()
  })

  it('unsupported formula yields unknown without numeric totals', () => {
    const summary = computeGradeSummary({
      assessments: fixture(),
      passingScore: 4,
      targetScore: 7,
      gradingSupported: false,
    })
    expect(summary.valid).toBe(false)
    expect(summary.passStatus).toBe('unknown')
    expect(summary.knownContribution).toBeNull()
  })
})
