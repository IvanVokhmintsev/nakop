import { describe, expect, it } from 'vitest'
import {
  effectiveLeafWeightBps,
  listDeadlineLeaves,
  resolveCourseLevelInputs,
  topLevelAssessments,
} from './assessment-tree'
import type { Assessment, AssessmentStatus } from './types'

type TreeAssessment = Assessment & { dueDate?: string | null }

function assessment(
  overrides: Partial<TreeAssessment> & Pick<Assessment, 'id' | 'title' | 'weightBps'>,
): TreeAssessment {
  return {
    courseId: 'course',
    parentId: null,
    module: null,
    isRequired: false,
    blockingMinScore: null,
    defaultEffortMinutes: null,
    sourceNote: null,
    sourceUrl: null,
    updatedBy: null,
    updatedAt: '2026-11-28T00:00:00.000Z',
    dueDate: null,
    ...overrides,
  }
}

function state(
  status: AssessmentStatus,
  actualScore: number | null = null,
  expectedScore: number | null = null,
) {
  return { status, actualScore, expectedScore }
}

describe('assessment-tree', () => {
  const homework = assessment({ id: 'hw', title: 'Домашние задания', weightBps: 3000 })
  const hw1 = assessment({
    id: 'hw1',
    title: 'ДЗ-1',
    weightBps: 4000,
    parentId: 'hw',
    dueDate: '2026-11-29',
  })
  const hw2 = assessment({
    id: 'hw2',
    title: 'ДЗ-2',
    weightBps: 6000,
    parentId: 'hw',
    dueDate: '2026-12-05',
  })
  const exam = assessment({
    id: 'exam',
    title: 'Экзамен',
    weightBps: 7000,
    dueDate: '2026-12-20',
    isRequired: true,
  })

  it('lists only top-level items for course weight sum', () => {
    expect(topLevelAssessments([homework, hw1, hw2, exam]).map((item) => item.id)).toEqual([
      'hw',
      'exam',
    ])
  })

  it('distributes parent weight across subtasks for planner/deadlines', () => {
    expect(effectiveLeafWeightBps(3000, 4000)).toBe(1200)
    expect(effectiveLeafWeightBps(3000, 6000)).toBe(1800)
  })

  it('exposes deadline leaves with due dates on control items and subtasks', () => {
    const leaves = listDeadlineLeaves([homework, hw1, hw2, exam])
    expect(leaves.map((item) => item.id)).toEqual(['hw1', 'hw2', 'exam'])
    expect(leaves[0]).toMatchObject({
      id: 'hw1',
      title: 'Домашние задания: ДЗ-1',
      dueDate: '2026-11-29',
      weightBps: 1200,
      parentId: 'hw',
    })
    expect(leaves.find((item) => item.id === 'exam')?.weightBps).toBe(7000)
  })

  it('aggregates a linear sub-formula into the parent course term', () => {
    const { inputs, warnings } = resolveCourseLevelInputs([homework, hw1, hw2, exam], {
      hw1: state('graded', 8),
      hw2: state('graded', 5),
      exam: state('pending', null, 7),
    })

    expect(warnings).toEqual([])
    expect(inputs).toHaveLength(2)
    const composite = inputs.find((item) => item.id === 'hw')!
    expect(composite.status).toBe('graded')
    // 0.4*8 + 0.6*5 = 3.2 + 3.0 = 6.2
    expect(composite.actualScore).toBeCloseTo(6.2, 8)
    expect(inputs.find((item) => item.id === 'exam')?.expectedScore).toBe(7)
  })

  it('keeps composite unknown when a subtask is still open', () => {
    const { inputs } = resolveCourseLevelInputs([homework, hw1, hw2], {
      hw1: state('graded', 10),
      hw2: state('pending', null, 8),
    })
    const composite = inputs[0]!
    expect(composite.status).toBe('pending')
    expect(composite.actualScore).toBeNull()
    expect(composite.expectedScore).toBeCloseTo(8.8, 8)
  })

  it('blocks when sub-formula weights do not sum to 100%', () => {
    const broken = assessment({ id: 'hw2b', title: 'ДЗ-2', weightBps: 5000, parentId: 'hw' })
    const { inputs, warnings } = resolveCourseLevelInputs([homework, hw1, broken], {
      hw1: state('graded', 8),
      hw2b: state('graded', 8),
    })
    expect(inputs.find((item) => item.id === 'hw')?.status).toBe('pending')
    expect(warnings.some((text) => /подформул/i.test(text))).toBe(true)
  })
})
