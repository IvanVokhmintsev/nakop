/** Domain types for ADSS. Identifiers stay English; UI copy is Russian. */

export type GroupRole = 'owner' | 'editor' | 'student'

export type AssessmentStatus =
  | 'pending'
  | 'in_progress'
  | 'submitted'
  | 'graded'
  | 'missed'

export type PassStatus =
  | 'confirmed_failure'
  | 'at_risk'
  | 'pass_secured'
  | 'uncertain'
  | 'unknown'

export type TargetStatus =
  | 'reached_by_known'
  | 'feasible'
  | 'impossible'
  | 'unknown'

export type PriorityMode = 'avoid_fail' | 'reach_targets'

export interface Profile {
  id: string
  displayName: string
  createdAt: string
}

/** Специальность (справочник). */
export interface Specialty {
  id: string
  name: string
  code: string | null
}

/**
 * Курс (поток): специальность + год поступления.
 * Не путать с `Course` — дисциплиной/offering внутри группы.
 */
export interface ProgramCohort {
  id: string
  specialtyId: string
  admissionYear: number
}

export interface StudyGroup {
  id: string
  name: string
  /** FK на курс (program_cohorts). */
  cohortId: string
  specialtyId: string
  specialtyName: string
  admissionYear: number
  ownerId: string
  createdAt: string
}

export interface GroupMember {
  groupId: string
  userId: string
  role: GroupRole
  joinedAt: string
}

export interface Course {
  id: string
  groupId: string
  title: string
  courseKey: string | null
  term: string
  /** HSE modules 1..4 when the offering is taught; empty = unknown. */
  modules: number[]
  teacherName: string | null
  passingScore: number
  gradingSupported: boolean
  gradingNote: string | null
  sourceNote: string | null
  sourceUrl: string | null
  updatedBy: string | null
  updatedAt: string
}

/**
 * Control item in a course formula (graded work).
 * weightBps: 1000 = 10%. Siblings in the active formula must sum to 10000.
 * Deadlines live in `Deadline` and link via `AssessmentDeadlineLink` (often 1:1, not always).
 * parentId is reserved for a future one-level sub-formula; MVP keeps it null and
 * uses a flat formula only (`assessment-tree` is unused in the product UI).
 */
export interface Assessment {
  id: string
  courseId: string
  /** Reserved for nested subtasks; MVP always null. */
  parentId: string | null
  title: string
  weightBps: number
  /** Module of intermediate attestation / session control; null = continuous / unknown. */
  module: number | null
  isRequired: boolean
  blockingMinScore: number | null
  defaultEffortMinutes: number | null
  sourceNote: string | null
  sourceUrl: string | null
  updatedBy: string | null
  updatedAt: string
}

export type DeadlineAudience = 'group' | 'user' | 'cohort'

/** Calendar deadline for a course offering (Europe/Moscow calendar day). */
export interface Deadline {
  id: string
  courseId: string
  audience: DeadlineAudience
  audienceUserId: string | null
  audienceCohortId: string | null
  title: string
  /** Inclusive calendar day; unknown deadlines are simply not stored. */
  dueDate: string
  sourceNote: string | null
  sourceUrl: string | null
  updatedBy: string | null
  updatedAt: string
}

/**
 * Link between a control item and a deadline.
 * `primary` is the planning due date when several deadlines are linked.
 */
export type AssessmentDeadlineRole = 'primary' | 'soft' | 'info'

export interface AssessmentDeadlineLink {
  assessmentId: string
  deadlineId: string
  role: AssessmentDeadlineRole
}

export interface UserCourseGoal {
  userId: string
  courseId: string
  targetScore: number
}

export interface UserAssessmentState {
  userId: string
  assessmentId: string
  status: AssessmentStatus
  actualScore: number | null
  expectedScore: number | null
  effortMinutesOverride: number | null
  remainingMinutes: number | null
  updatedAt: string
}

export interface StudyCapacity {
  userId: string
  date: string
  availableMinutes: number
}

export interface CourseReview {
  id: string
  authorId: string
  courseId: string
  assessmentId: string | null
  effortMinutes: number | null
  difficulty: number | null
  comment: string | null
  createdAt: string
}

export interface AssessmentInput {
  id: string
  title: string
  weightBps: number
  isRequired: boolean
  blockingMinScore: number | null
  status: AssessmentStatus
  /** Confirmed score for graded/missed. Null is not zero. */
  actualScore: number | null
  expectedScore: number | null
}

export interface GradeSummary {
  valid: boolean
  warnings: string[]
  knownContribution: number | null
  minPossible: number | null
  maxPossible: number | null
  remainingWeight: number | null
  requiredAverageForTarget: number | null
  scenarioGrade: number | null
  scenarioComplete: boolean
  passStatus: PassStatus
  targetStatus: TargetStatus
  blockingIssues: string[]
  requiredScoreByAssessment: Record<string, number | null>
}

export interface PlannerTask {
  id: string
  courseId: string
  courseTitle: string
  title: string
  dueDate: string | null
  remainingMinutes: number | null
  weightBps: number
  expectedScore: number | null
  isRequired: boolean
  blockingMinScore: number | null
  status: AssessmentStatus
  gradingSupported: boolean
  passingScore: number
  targetScore: number | null
  maxPossible: number | null
  maxGain: number
  potentialGain: number | null
  effortSource: 'personal_remaining' | 'personal_override' | 'editor' | 'unknown'
}

export interface RankedTask {
  task: PlannerTask
  level: 1 | 2 | 3
  slackMinutes: number | null
  gainPerHour: number | null
  maxGainPerHour: number | null
  reasons: string[]
}

export interface DayAllocation {
  date: string
  items: Array<{
    taskId: string
    title: string
    courseTitle: string
    minutes: number
  }>
  usedMinutes: number
  availableMinutes: number | null
}

export interface PlanConflict {
  taskId: string
  title: string
  deficitMinutes: number
  message: string
}

export interface StudyPlan {
  ranked: RankedTask[]
  accepted: RankedTask[]
  conflicts: PlanConflict[]
  needsClarification: RankedTask[]
  overdue: RankedTask[]
  backlog: RankedTask[]
  schedule: DayAllocation[]
  todayRecommendation: RankedTask | null
  incompleteCapacity: boolean
  explanations: string[]
}
