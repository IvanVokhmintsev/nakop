import { describe, expect, it } from 'vitest'
import { applyUniformScenario, computeGradeSummary } from './grade-engine'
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

describe('Grade Engine — границы и неполные данные', () => {
  function calculate(assessments: AssessmentInput[], targetScore: number | null = 7) {
    return computeGradeSummary({ assessments, targetScore, passingScore: 4, gradingSupported: true })
  }

  it('ignores zero weight in a scenario, but still checks its blocking minimum', () => {
    const rows = fixture({ quiz: { weightBps: 10000 }, project: { weightBps: 0 }, exam: { weightBps: 0 } })
    const summary = calculate(rows)
    expect(summary.scenarioGrade).toBe(8)
    expect(summary.passStatus).toBe('uncertain')
    expect(summary.requiredScoreByAssessment.exam).toBeNull()
    expect(calculate(rows.map(row => row.id === 'exam' ? { ...row, status: 'missed', actualScore: 0 } : row)).passStatus)
      .toBe('confirmed_failure')
  })

  it('rejects excessive and fractional weights without normalizing them', () => {
    expect(calculate(fixture({ project: { weightBps: 4000 } })).valid).toBe(false)
    expect(calculate(fixture({ project: { weightBps: 3000.5 }, quiz: { weightBps: 2999.5 } })).valid).toBe(false)
  })

  it.each([NaN, Infinity, -1, 11])('rejects invalid score %s in all supported score fields', value => {
    for (const item of [{ actualScore: value }, { expectedScore: value }, { blockingMinScore: value }]) {
      expect(calculate(fixture({ quiz: item }))).toMatchObject({
        valid: false, minPossible: null, scenarioGrade: null, passStatus: 'unknown',
      })
    }
  })

  it('compares final results directly when no weighted work remains', () => {
    const rows = fixture({ project: { status: 'graded', actualScore: 8 }, exam: { status: 'graded', actualScore: 8 } })
    expect(calculate(rows, 8)).toMatchObject({ requiredAverageForTarget: null, targetStatus: 'reached_by_known', passStatus: 'pass_secured' })
    expect(calculate(rows, 9).targetStatus).toBe('impossible')
  })

  it('retains a requirement above 10 and floors an already met requirement at zero', () => {
    const rows = fixture({ quiz: { actualScore: 0 }, project: { expectedScore: 0 } })
    expect(calculate(rows, 9).targetStatus).toBe('impossible')
    expect(calculate(rows, 9).requiredScoreByAssessment.exam).toBe(22.5)
    expect(calculate(fixture({ exam: { expectedScore: 10 } }), 1).requiredScoreByAssessment.project).toBe(0)
  })

  it('keeps submitted or overdue work unknown until an explicit grade or confirmed miss', () => {
    const rows = fixture({ exam: { status: 'submitted' } }).map(row => ({ ...row, dueDate: '2000-01-01' }))
    expect(calculate(rows)).toMatchObject({ maxPossible: 9.4, passStatus: 'uncertain', scenarioGrade: null })
    expect(calculate(fixture({ exam: { status: 'missed', isRequired: false } })).passStatus).toBe('confirmed_failure')
    expect(calculate(fixture({ exam: { status: 'graded' } })).valid).toBe(false)
  })

  it('reports blockers and open obligations separately from weighted targets', () => {
    const rows = fixture({ exam: { expectedScore: 3 } })
    const summary = calculate(rows, 2)
    expect(summary).toMatchObject({ targetStatus: 'reached_by_known', passStatus: 'at_risk' })
    expect(summary.blockingIssues.join(' ')).toContain('ещё не закрыт')
    expect(calculate(fixture({ exam: { status: 'missed', actualScore: 0, blockingMinScore: null } })).passStatus)
      .toBe('confirmed_failure')
  })

  it('uses the raw pass boundary; a scenario is neither proof of passing nor proof of failure', () => {
    const rows = fixture({ quiz: { weightBps: 10000, actualScore: 3.999 }, project: { weightBps: 0 },
      exam: { weightBps: 0, isRequired: false, blockingMinScore: null } })
    expect(calculate(rows).passStatus).toBe('confirmed_failure')
    expect(calculate(fixture({ project: { expectedScore: 0 }, exam: { expectedScore: 0, blockingMinScore: null } })).passStatus).toBe('at_risk')
    expect(calculate(fixture({ project: { expectedScore: 8 }, exam: { expectedScore: 8 } })).passStatus).toBe('uncertain')
  })

  it('returns a range for incomplete scenarios and only fills missing expectations in a preview', () => {
    const rows = fixture({ project: { expectedScore: 8 } })
    const summary = calculate(rows)
    expect(summary.scenarioGrade).toBeNull()
    expect(summary.requiredScoreByAssessment.project).toBeNull()
    expect(summary.requiredAverageForTarget).toBeCloseTo(6.5714)
    expect(summary.requiredScoreByAssessment.exam).toBeCloseTo(5.5)
    const preview = applyUniformScenario(rows, 7)
    expect(preview.map(row => row.expectedScore)).toEqual([null, 8, 7])
    expect(rows[2]?.expectedScore).toBeNull()
    expect(calculate(preview).scenarioGrade).toBeCloseTo(7.6)
    expect(calculate(rows, null).targetStatus).toBe('unknown')
  })
})
