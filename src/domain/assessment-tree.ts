/**
 * Nested control-item helpers for a future sub-formula MVP+.
 * Not wired into product UI/loaders yet: current product uses a flat course formula.
 * Due dates come from linked `Deadline` rows (optional on the node for tree demos).
 */
import { computeGradeSummary } from './grade-engine'
import type {
  Assessment,
  AssessmentInput,
  AssessmentStatus,
  UserAssessmentState,
} from './types'

type AssessmentNode = Pick<
  Assessment,
  | 'id'
  | 'title'
  | 'weightBps'
  | 'parentId'
  | 'isRequired'
  | 'blockingMinScore'
> & {
  /** Optional resolved planning date when the caller already joined deadlines. */
  dueDate?: string | null
}

type StateSlice = Pick<UserAssessmentState, 'status' | 'actualScore' | 'expectedScore'>

export interface DeadlineLeaf {
  id: string
  parentId: string | null
  title: string
  dueDate: string | null
  weightBps: number
  isRequired: boolean
  blockingMinScore: number | null
  defaultEffortMinutes: number | null
  courseId: string
}

/** Course-formula terms only (parents / leaf roots). Subtasks are excluded. */
export function topLevelAssessments<T extends { parentId: string | null }>(assessments: T[]): T[] {
  return assessments.filter((item) => item.parentId === null)
}

export function childrenOf<T extends { id: string; parentId: string | null }>(
  assessments: T[],
  parentId: string,
): T[] {
  return assessments.filter((item) => item.parentId === parentId)
}

/** Leaf share of the parent course weight: parentBps * childBps / 10000. */
export function effectiveLeafWeightBps(parentWeightBps: number, childWeightBps: number): number {
  return Math.round((parentWeightBps * childWeightBps) / 10000)
}

function stateOrPending(state: StateSlice | undefined): StateSlice {
  return state ?? { status: 'pending', actualScore: null, expectedScore: null }
}

function toInput(node: AssessmentNode, state: StateSlice): AssessmentInput {
  return {
    id: node.id,
    title: node.title,
    weightBps: node.weightBps,
    isRequired: node.isRequired,
    blockingMinScore: node.blockingMinScore,
    status: state.status,
    actualScore: state.actualScore,
    expectedScore: state.expectedScore,
  }
}

function allConfirmed(inputs: AssessmentInput[]): boolean {
  return inputs.every((item) => item.status === 'graded' || item.status === 'missed')
}

function anyInProgress(inputs: AssessmentInput[]): boolean {
  return inputs.some((item) => item.status === 'in_progress' || item.status === 'submitted')
}

/**
 * Collapse one-level sub-formulas into course-level AssessmentInput rows.
 * Personal scores on a composite parent are ignored when children exist.
 */
export function resolveCourseLevelInputs(
  assessments: AssessmentNode[],
  states: ReadonlyMap<string, StateSlice> | Record<string, StateSlice>,
): { inputs: AssessmentInput[]; warnings: string[] } {
  const stateOf = (id: string): StateSlice => {
    if (states instanceof Map) return stateOrPending(states.get(id))
    return stateOrPending((states as Record<string, StateSlice>)[id])
  }

  const warnings: string[] = []
  const roots = topLevelAssessments(assessments)
  const inputs: AssessmentInput[] = []

  for (const root of roots) {
    const children = childrenOf(assessments, root.id)
    if (children.length === 0) {
      inputs.push(toInput(root, stateOf(root.id)))
      continue
    }

    if (children.some((child) => child.parentId !== root.id)) {
      warnings.push(`«${root.title}»: нарушена иерархия подзадач.`)
    }

    const childInputs = children.map((child) => toInput(child, stateOf(child.id)))
    const subSummary = computeGradeSummary({
      assessments: childInputs,
      passingScore: 0,
      targetScore: null,
      gradingSupported: true,
    })

    if (!subSummary.valid) {
      warnings.push(
        `«${root.title}»: подформула неполная или некорректна (${subSummary.warnings[0] ?? 'проверьте веса подзадач'}).`,
      )
      inputs.push({
        id: root.id,
        title: root.title,
        weightBps: root.weightBps,
        isRequired: root.isRequired || children.some((child) => child.isRequired),
        blockingMinScore: root.blockingMinScore,
        status: 'pending',
        actualScore: null,
        expectedScore: null,
      })
      continue
    }

    let status: AssessmentStatus = 'pending'
    let actualScore: number | null = null
    let expectedScore: number | null = null

    if (allConfirmed(childInputs)) {
      status = 'graded'
      actualScore = subSummary.knownContribution
    } else {
      status = anyInProgress(childInputs) ? 'in_progress' : 'pending'
      expectedScore = subSummary.scenarioComplete ? subSummary.scenarioGrade : null
    }

    inputs.push({
      id: root.id,
      title: root.title,
      weightBps: root.weightBps,
      isRequired: root.isRequired || children.some((child) => child.isRequired),
      blockingMinScore: root.blockingMinScore,
      status,
      actualScore,
      expectedScore,
    })
  }

  return { inputs, warnings }
}

/**
 * Planner / nearest-deadlines units: leaf control items.
 * Composite parents are replaced by their subtasks with effective course weights.
 */
export function listDeadlineLeaves(
  assessments: Array<
    AssessmentNode & Pick<Assessment, 'courseId' | 'defaultEffortMinutes'>
  >,
): DeadlineLeaf[] {
  const leaves: DeadlineLeaf[] = []
  for (const root of topLevelAssessments(assessments)) {
    const children = childrenOf(assessments, root.id)
    if (children.length === 0) {
      leaves.push({
        id: root.id,
        parentId: null,
        title: root.title,
        dueDate: root.dueDate ?? null,
        weightBps: root.weightBps,
        isRequired: root.isRequired,
        blockingMinScore: root.blockingMinScore,
        defaultEffortMinutes: root.defaultEffortMinutes,
        courseId: root.courseId,
      })
      continue
    }
    for (const child of children) {
      leaves.push({
        id: child.id,
        parentId: root.id,
        title: `${root.title}: ${child.title}`,
        dueDate: child.dueDate ?? null,
        weightBps: effectiveLeafWeightBps(root.weightBps, child.weightBps),
        isRequired: child.isRequired || root.isRequired,
        blockingMinScore: child.blockingMinScore ?? root.blockingMinScore,
        defaultEffortMinutes: child.defaultEffortMinutes,
        courseId: child.courseId,
      })
    }
  }
  return leaves
}
