/**
 * Shared data-layer contract for parallel team work.
 * Implement via supabase-repository.ts or demo-repository.ts.
 * Do not change without a dedicated PR reviewed by affected roles.
 */
import type {
  Assessment,
  AssessmentDeadlineLink,
  AssessmentDeadlineRole,
  Course,
  CourseReview,
  Deadline,
  DeadlineAudience,
  GroupMember,
  GroupRole,
  Profile,
  ProgramCohort,
  Specialty,
  StudyCapacity,
  StudyGroup,
  UserAssessmentState,
  UserCourseGoal,
} from '@/domain/types'

export interface CohortSelection {
  /** Existing specialty id, or omit when creating by name. */
  specialtyId?: string | null
  /** Used when specialtyId is empty; upserts specialty by name. */
  specialtyName?: string | null
  admissionYear: number
}

export interface EnrolledCohort extends ProgramCohort {
  specialtyName: string
}

export interface CreateGroupInput extends CohortSelection {
  name: string
}

export interface CreateGroupResult {
  group: StudyGroup
}

export interface JoinGroupResult {
  group: StudyGroup
  membership: GroupMember
}

export interface UpsertCourseInput {
  groupId: string
  title: string
  courseKey?: string | null
  term: string
  /** HSE modules 1..4; omit/empty when unknown. */
  modules?: number[]
  teacherName?: string | null
  passingScore: number
  gradingSupported: boolean
  gradingNote?: string | null
  sourceNote?: string | null
  sourceUrl?: string | null
}

export interface UpsertAssessmentInput {
  courseId: string
  /** Top-level term when null/omitted; otherwise id of a top-level parent. */
  parentId?: string | null
  title: string
  weightBps: number
  /** Module 1..4 for session/module control; null = continuous / unknown. */
  module?: number | null
  isRequired: boolean
  blockingMinScore?: number | null
  defaultEffortMinutes?: number | null
  sourceNote?: string | null
  sourceUrl?: string | null
}

export type DeadlinePatch = Partial<Omit<UpsertDeadlineInput, 'audience'>>

export interface UpsertDeadlineInput {
  audience?: DeadlineAudience
  courseId: string
  title: string
  dueDate: string
  sourceNote?: string | null
  sourceUrl?: string | null
}

export interface CohortDeadlineEvent {
  deadlineId: string
  title: string
  dueDate: string
  sourceNote: string | null
  sourceUrl: string | null
  courseId: string
  courseTitle: string
  groupId: string
  groupName: string
  canOpenCourse: boolean
}

export interface AdssRepository {
  getProfile(userId: string): Promise<Profile | null>
  upsertProfile(profile: Pick<Profile, 'id' | 'displayName'>): Promise<Profile>

  listSpecialties(): Promise<Specialty[]>
  listMyCohorts(userId: string): Promise<EnrolledCohort[]>
  joinCohort(userId: string, input: CohortSelection): Promise<string>
  leaveCohort(userId: string, cohortId: string): Promise<void>

  listMyGroups(userId: string): Promise<StudyGroup[]>
  /** Groups in enrolled cohorts that the user has not joined. */
  listJoinableGroups(userId: string): Promise<StudyGroup[]>
  createGroup(userId: string, input: CreateGroupInput): Promise<CreateGroupResult>
  joinGroup(userId: string, groupId: string): Promise<JoinGroupResult>
  /** Leave a group. If the sole owner leaves and others remain, ownership is transferred. */
  leaveGroup(userId: string, groupId: string): Promise<void>
  updateGroup(userId: string, groupId: string, input: CreateGroupInput): Promise<StudyGroup>
  getMembership(groupId: string, userId: string): Promise<GroupMember | null>
  listMembers(groupId: string): Promise<GroupMember[]>

  listCourses(groupId: string): Promise<Course[]>
  createCourse(editorId: string, input: UpsertCourseInput): Promise<Course>
  updateCourse(
    editorId: string,
    courseId: string,
    patch: Partial<UpsertCourseInput>,
  ): Promise<Course>

  listAssessments(courseId: string): Promise<Assessment[]>
  createAssessment(editorId: string, input: UpsertAssessmentInput): Promise<Assessment>
  updateAssessment(
    editorId: string,
    assessmentId: string,
    patch: Partial<UpsertAssessmentInput>,
  ): Promise<Assessment>

  listCohortDeadlineEvents(userId: string): Promise<CohortDeadlineEvent[]>
  listDeadlines(courseId: string, userId: string): Promise<Deadline[]>
  createDeadline(editorId: string, input: UpsertDeadlineInput): Promise<Deadline>
  updateDeadline(
    editorId: string,
    deadlineId: string,
    patch: DeadlinePatch,
  ): Promise<Deadline>
  deleteDeadline(editorId: string, deadlineId: string): Promise<void>
  listAssessmentDeadlineLinks(assessmentIds: string[], userId: string): Promise<AssessmentDeadlineLink[]>
  linkAssessmentDeadline(
    editorId: string,
    assessmentId: string,
    deadlineId: string,
    role?: AssessmentDeadlineRole,
  ): Promise<AssessmentDeadlineLink>
  unlinkAssessmentDeadline(
    editorId: string,
    assessmentId: string,
    deadlineId: string,
  ): Promise<void>
  /**
   * Set or clear the primary planning deadline for an assessment.
   * Creates a deadline row when needed; removes an orphan primary when cleared.
   */
  syncAssessmentPrimaryDueDate(
    editorId: string,
    assessmentId: string,
    dueDate: string | null,
  ): Promise<Deadline | null>

  getGoal(userId: string, courseId: string): Promise<UserCourseGoal | null>
  upsertGoal(userId: string, courseId: string, targetScore: number): Promise<UserCourseGoal>

  listAssessmentStates(
    userId: string,
    assessmentIds: string[],
  ): Promise<UserAssessmentState[]>
  upsertAssessmentState(
    userId: string,
    state: Omit<UserAssessmentState, 'userId' | 'updatedAt'> & { updatedAt?: string },
  ): Promise<UserAssessmentState>

  listCapacity(userId: string, fromDate: string, toDate: string): Promise<StudyCapacity[]>
  upsertCapacity(
    userId: string,
    date: string,
    availableMinutes: number,
  ): Promise<StudyCapacity>

  /** In-group course reviews (UC-05). Does not affect grades or weights. */
  listCourseReviews(courseId: string, userId: string): Promise<CourseReview[]>
  upsertCourseReview(
    authorId: string,
    input: UpsertCourseReviewInput,
  ): Promise<CourseReview>
  deleteCourseReview(authorId: string, reviewId: string): Promise<void>
}

export interface UpsertCourseReviewInput {
  /** When set, updates that row (must belong to authorId). */
  id?: string
  courseId: string
  assessmentId?: string | null
  effortMinutes?: number | null
  difficulty?: number | null
  comment?: string | null
}

export type EditorRole = Extract<GroupRole, 'owner' | 'editor'>

export function canEditGroupStructure(role: GroupRole | null | undefined): boolean {
  return role === 'owner' || role === 'editor'
}

export function formatGroupCohortLabel(group: Pick<StudyGroup, 'specialtyName' | 'admissionYear'>): string {
  return `${group.specialtyName} · поступление ${group.admissionYear}`
}
