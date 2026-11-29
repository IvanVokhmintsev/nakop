import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AdssRepository,
  UpsertAssessmentInput,
  UpsertCourseInput,
  UpsertCourseReviewInput,
  UpsertDeadlineInput,
} from './repositories'
import type {
  Assessment,
  AssessmentDeadlineLink,
  AssessmentDeadlineRole,
  Course,
  CourseReview,
  Deadline,
  DeadlineAudience,
  GroupMember,
  Profile,
  Specialty,
  StudyCapacity,
  StudyGroup,
  UserAssessmentState,
  UserCourseGoal,
} from '@/domain/types'
import { getSupabase } from '@/lib/supabase'
import {
  availableMinutesSchema,
  difficultySchema,
  effortMinutesSchema,
  scoreSchema,
  weightBpsSchema,
} from '@/domain/validation'
import { validateMinutes } from './repository-validation'

interface ProfileRow {
  id: string
  display_name: string
  created_at: string
}

interface SpecialtyRow {
  id: string
  name: string
  code: string | null
}

interface GroupRow {
  id: string
  name: string
  cohort_id: string
  owner_id: string
  created_at: string
  specialty_id?: string
  specialty_name?: string
  admission_year?: number
  program_cohorts?: {
    admission_year: number
    specialties: { id: string; name: string }
  } | null
}

interface MemberRow {
  group_id: string
  user_id: string
  role: GroupMember['role']
  joined_at: string
}

interface ChangeAuditRow {
  updated_by: string | null
  updated_at: string
}

interface CourseRow extends ChangeAuditRow {
  id: string
  group_id: string
  title: string
  course_key: string | null
  term: string
  modules: number[] | null
  teacher_name: string | null
  passing_score: number
  grading_supported: boolean
  grading_note: string | null
  source_note: string | null
  source_url: string | null
}

interface AssessmentRow extends ChangeAuditRow {
  id: string
  course_id: string
  parent_id: string | null
  title: string
  weight_bps: number
  module: number | null
  is_required: boolean
  blocking_min_score: number | null
  default_effort_minutes: number | null
  source_note: string | null
  source_url: string | null
}

interface DeadlineRow extends ChangeAuditRow {
  audience: DeadlineAudience
  audience_user_id: string | null
  audience_cohort_id: string | null
  id: string
  course_id: string
  title: string
  due_date: string
  source_note: string | null
  source_url: string | null
}

interface AssessmentDeadlineRow {
  assessment_id: string
  deadline_id: string
  role: AssessmentDeadlineRole
}

interface GoalRow {
  user_id: string
  course_id: string
  target_score: number
}

interface StateRow {
  user_id: string
  assessment_id: string
  status: UserAssessmentState['status']
  actual_score: number | null
  expected_score: number | null
  effort_minutes_override: number | null
  remaining_minutes: number | null
  updated_at: string
}

interface CapacityRow {
  user_id: string
  date: string
  available_minutes: number
}

interface CourseReviewRow {
  id: string
  author_id: string
  course_id: string
  assessment_id: string | null
  effort_minutes: number | null
  difficulty: number | null
  comment: string | null
  created_at: string
}

function checked<T>(result: { data: unknown; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    // Keep constraint details and personal payloads out of user-facing errors.
    if (result.error.code === '22023' || result.error.code === '42501') {
      const safeMessages = [
        'Войдите в аккаунт',
        'Группа не найдена',
        'Выберите год поступления',
        'Укажите специальность',
        'Специальность не найдена',
        'Проверьте введённые данные',
        'Изменять группу может только владелец или редактор',
        'Сначала вступите в поток этой группы',
        'Сначала выйдите из групп этого потока',
      ]
      throw new Error(safeMessages.includes(result.error.message) ? result.error.message : 'Нет доступа для этой операции')
    }
    if (result.error.code === '23503' && result.error.message.includes('group_members_enrollment_fkey')) {
      throw new Error('Все участники группы должны вступить в новый поток')
    }
    if (result.error.code?.startsWith('22') || result.error.code?.startsWith('23')) {
      throw new Error('Проверьте введённые данные')
    }
    if (result.error.code === 'PGRST116') throw new Error('Запись недоступна')
    throw new Error('Не удалось выполнить запрос к Supabase')
  }
  return result.data as T
}

function toProfile(row: ProfileRow): Profile {
  return { id: row.id, displayName: row.display_name, createdAt: row.created_at }
}

function toSpecialty(row: SpecialtyRow): Specialty {
  return { id: row.id, name: row.name, code: row.code }
}

function toGroup(row: GroupRow): StudyGroup {
  const specialtyId = row.specialty_id ?? row.program_cohorts?.specialties.id
  const specialtyName = row.specialty_name ?? row.program_cohorts?.specialties.name
  const admissionYear = row.admission_year ?? row.program_cohorts?.admission_year
  if (!specialtyId || !specialtyName || admissionYear === undefined) {
    throw new Error('Не удалось загрузить курс группы')
  }
  return {
    id: row.id,
    name: row.name,
    cohortId: row.cohort_id,
    specialtyId,
    specialtyName,
    admissionYear,
    ownerId: row.owner_id,
    createdAt: row.created_at,
  }
}

const groupSelect = 'id,name,cohort_id,owner_id,created_at,program_cohorts!inner(admission_year,specialties!inner(id,name))'

function toMember(row: MemberRow): GroupMember {
  return { groupId: row.group_id, userId: row.user_id, role: row.role, joinedAt: row.joined_at }
}

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    groupId: row.group_id,
    title: row.title,
    courseKey: row.course_key,
    term: row.term,
    modules: [...(row.modules ?? [])].sort((a, b) => a - b),
    teacherName: row.teacher_name,
    passingScore: row.passing_score,
    gradingSupported: row.grading_supported,
    gradingNote: row.grading_note,
    sourceNote: row.source_note,
    sourceUrl: row.source_url,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  }
}

function toAssessment(row: AssessmentRow): Assessment {
  return {
    id: row.id,
    courseId: row.course_id,
    parentId: row.parent_id ?? null,
    title: row.title,
    weightBps: row.weight_bps,
    module: row.module,
    isRequired: row.is_required,
    blockingMinScore: row.blocking_min_score,
    defaultEffortMinutes: row.default_effort_minutes,
    sourceNote: row.source_note,
    sourceUrl: row.source_url,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  }
}

function toDeadline(row: DeadlineRow): Deadline {
  return {
    id: row.id,
    courseId: row.course_id,
    audience: row.audience,
    audienceUserId: row.audience_user_id,
    audienceCohortId: row.audience_cohort_id,
    title: row.title,
    dueDate: row.due_date,
    sourceNote: row.source_note,
    sourceUrl: row.source_url,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  }
}

function toAssessmentDeadlineLink(row: AssessmentDeadlineRow): AssessmentDeadlineLink {
  return {
    assessmentId: row.assessment_id,
    deadlineId: row.deadline_id,
    role: row.role,
  }
}

function toState(row: StateRow): UserAssessmentState {
  return {
    userId: row.user_id,
    assessmentId: row.assessment_id,
    status: row.status,
    actualScore: row.actual_score,
    expectedScore: row.expected_score,
    effortMinutesOverride: row.effort_minutes_override,
    remainingMinutes: row.remaining_minutes,
    updatedAt: row.updated_at,
  }
}

function toGoal(row: GoalRow): UserCourseGoal {
  return { userId: row.user_id, courseId: row.course_id, targetScore: row.target_score }
}

function toCapacity(row: CapacityRow): StudyCapacity {
  return { userId: row.user_id, date: row.date, availableMinutes: row.available_minutes }
}

function toCourseReview(row: CourseReviewRow): CourseReview {
  return {
    id: row.id,
    authorId: row.author_id,
    courseId: row.course_id,
    assessmentId: row.assessment_id,
    effortMinutes: row.effort_minutes,
    difficulty: row.difficulty,
    comment: row.comment,
    createdAt: row.created_at,
  }
}

function reviewFields(input: UpsertCourseReviewInput) {
  const effortMinutes = input.effortMinutes === undefined
    ? undefined
    : input.effortMinutes === null
      ? null
      : effortMinutesSchema.parse(input.effortMinutes)
  const difficulty = input.difficulty === undefined
    ? undefined
    : input.difficulty === null
      ? null
      : difficultySchema.parse(input.difficulty)
  const comment = input.comment === undefined
    ? undefined
    : input.comment === null || !input.comment.trim()
      ? null
      : input.comment.trim().slice(0, 2000)
  return {
    course_id: input.courseId,
    assessment_id: input.assessmentId === undefined ? null : input.assessmentId,
    effort_minutes: effortMinutes,
    difficulty,
    comment,
  }
}

function courseFields(input: Partial<UpsertCourseInput>) {
  scoreSchema.optional().parse(input.passingScore)
  return {
    title: input.title,
    course_key: input.courseKey,
    term: input.term,
    ...(input.modules !== undefined ? { modules: input.modules } : {}),
    teacher_name: input.teacherName,
    passing_score: input.passingScore,
    grading_supported: input.gradingSupported,
    grading_note: input.gradingNote,
    source_note: input.sourceNote,
    source_url: input.sourceUrl,
  }
}

function assessmentFields(input: Partial<UpsertAssessmentInput>) {
  weightBpsSchema.optional().parse(input.weightBps)
  scoreSchema.nullish().parse(input.blockingMinScore)
  validateMinutes(input.defaultEffortMinutes)
  return {
    parent_id: input.parentId,
    title: input.title,
    weight_bps: input.weightBps,
    ...(input.module !== undefined ? { module: input.module } : {}),
    is_required: input.isRequired,
    blocking_min_score: input.blockingMinScore,
    default_effort_minutes: input.defaultEffortMinutes,
    source_note: input.sourceNote,
    source_url: input.sourceUrl,
  }
}

function deadlineFields(input: Partial<UpsertDeadlineInput>) {
  return {
    title: input.title,
    due_date: input.dueDate,
    source_note: input.sourceNote,
    source_url: input.sourceUrl,
  }
}

export function createSupabaseRepository(client: SupabaseClient | null = getSupabase()): AdssRepository {
  if (!client) throw new Error('Supabase не настроен')
  const db = client

  async function requireUser(userId: string) {
    const { data, error } = await db.auth.getSession()
    if (error || data.session?.user.id !== userId) throw new Error('Войдите в свой аккаунт')
  }

  return {
    async getProfile(userId) {
      await requireUser(userId)
      const row = checked<ProfileRow | null>(await db.from('profiles').select().eq('id', userId).maybeSingle())
      return row && toProfile(row)
    },
    async upsertProfile(profile) {
      await requireUser(profile.id)
      return toProfile(checked<ProfileRow>(await db.from('profiles')
        .upsert({ id: profile.id, display_name: profile.displayName.trim() }).select().single()))
    },
    async listSpecialties() {
      return checked<SpecialtyRow[]>(await db.from('specialties').select().order('name').order('id')).map(toSpecialty)
    },
    async listMyCohorts(userId) {
      await requireUser(userId)
      const rows = checked<{
        program_cohorts: { id: string; admission_year: number; specialties: { id: string; name: string } }
      }[]>(await db.from('cohort_members')
        .select('program_cohorts!inner(id,admission_year,specialties!inner(id,name))')
        .eq('user_id', userId)
        .order('joined_at'))
      return rows.map(({ program_cohorts: row }) => ({
        id: row.id, admissionYear: row.admission_year,
        specialtyId: row.specialties.id, specialtyName: row.specialties.name,
      }))
    },
    async joinCohort(userId, input) {
      await requireUser(userId)
      return checked<string>(await db.rpc('join_cohort', {
        p_admission_year: input.admissionYear,
        p_specialty_id: input.specialtyId ?? null,
        p_specialty_name: input.specialtyName ?? null,
      }))
    },
    async leaveCohort(userId, cohortId) {
      await requireUser(userId)
      checked(await db.rpc('leave_cohort', { p_cohort_id: cohortId }))
    },
    async listMyGroups(userId) {
      await requireUser(userId)
      const rows = checked<GroupRow[]>(await db.from('study_groups')
        .select(`${groupSelect},group_members!inner(user_id)`)
        .eq('group_members.user_id', userId)
        .order('created_at'))
      return rows.map(toGroup)
    },
    async listJoinableGroups(userId) {
      await requireUser(userId)
      const [allGroups, mine] = await Promise.all([
        checked<GroupRow[]>(await db.from('study_groups').select(groupSelect).order('name').order('id')),
        checked<{ group_id: string }[]>(await db.from('group_members').select('group_id').eq('user_id', userId)),
      ])
      const memberIds = new Set(mine.map((row) => row.group_id))
      return allGroups.filter((row) => !memberIds.has(row.id)).map(toGroup)
    },
    async createGroup(userId, input) {
      await requireUser(userId)
      const result = checked<{ group: GroupRow }>(await db.rpc('create_group', {
        p_name: input.name,
        p_admission_year: input.admissionYear,
        p_specialty_id: input.specialtyId ?? null,
        p_specialty_name: input.specialtyName ?? null,
      }))
      return { group: toGroup(result.group) }
    },
    async joinGroup(userId, groupId) {
      await requireUser(userId)
      const result = checked<{ group: GroupRow; membership: MemberRow }>(await db.rpc('join_group', {
        p_group_id: groupId,
      }))
      return { group: toGroup(result.group), membership: toMember(result.membership) }
    },
    async leaveGroup(userId, groupId) {
      await requireUser(userId)
      checked(await db.rpc('leave_group', { p_group_id: groupId }))
    },
    async updateGroup(userId, groupId, input) {
      await requireUser(userId)
      const result = checked<{ group: GroupRow }>(await db.rpc('update_group', {
        p_group_id: groupId,
        p_name: input.name,
        p_admission_year: input.admissionYear,
        p_specialty_id: input.specialtyId ?? null,
        p_specialty_name: input.specialtyName ?? null,
      }))
      return toGroup(result.group)
    },
    async getMembership(groupId, userId) {
      const row = checked<MemberRow | null>(await db.from('group_members')
        .select().eq('group_id', groupId).eq('user_id', userId).maybeSingle())
      return row && toMember(row)
    },
    async listMembers(groupId) {
      return checked<MemberRow[]>(await db.from('group_members').select().eq('group_id', groupId)
        .order('joined_at').order('user_id')).map(toMember)
    },
    async listCourses(groupId) {
      return checked<CourseRow[]>(await db.from('courses').select().eq('group_id', groupId)
        .order('title').order('id')).map(toCourse)
    },
    async createCourse(editorId, input) {
      await requireUser(editorId)
      return toCourse(checked<CourseRow>(await db.from('courses')
        .insert({ group_id: input.groupId, ...courseFields(input) }).select().single()))
    },
    async updateCourse(editorId, courseId, patch) {
      await requireUser(editorId)
      const fields = courseFields(patch)
      if (Object.values(fields).every((value) => value === undefined)) throw new Error('Не указаны поля курса')
      const query = db.from('courses').update(fields).eq('id', courseId)
      if (patch.groupId !== undefined) query.eq('group_id', patch.groupId)
      return toCourse(checked<CourseRow>(await query.select().single()))
    },
    async listAssessments(courseId) {
      return checked<AssessmentRow[]>(await db.from('assessments').select().eq('course_id', courseId)
        .order('title').order('id')).map(toAssessment)
    },
    async createAssessment(editorId, input) {
      await requireUser(editorId)
      return toAssessment(checked<AssessmentRow>(await db.from('assessments')
        .insert({ course_id: input.courseId, ...assessmentFields(input) }).select().single()))
    },
    async updateAssessment(editorId, assessmentId, patch) {
      await requireUser(editorId)
      const fields = assessmentFields(patch)
      if (Object.values(fields).every((value) => value === undefined)) throw new Error('Не указаны поля задания')
      const query = db.from('assessments').update(fields).eq('id', assessmentId)
      if (patch.courseId !== undefined) query.eq('course_id', patch.courseId)
      return toAssessment(checked<AssessmentRow>(await query.select().single()))
    },
    async listCohortDeadlineEvents(userId) {
      await requireUser(userId)
      const rows = checked<{
        deadline_id: string; title: string; due_date: string; source_note: string | null; source_url: string | null;
        course_id: string; course_title: string; group_id: string; group_name: string; can_open_course: boolean
      }[]>(await db.rpc('list_cohort_deadlines'))
      return rows.map(row => ({
        deadlineId: row.deadline_id, title: row.title, dueDate: row.due_date,
        sourceNote: row.source_note, sourceUrl: row.source_url,
        courseId: row.course_id, courseTitle: row.course_title, groupId: row.group_id, groupName: row.group_name,
        canOpenCourse: row.can_open_course,
      }))
    },
    async listDeadlines(courseId, userId) {
      await requireUser(userId)
      return checked<DeadlineRow[]>(await db.from('deadlines').select().eq('course_id', courseId)
        .order('due_date').order('title').order('id')).map(toDeadline)
    },
    async createDeadline(editorId, input) {
      await requireUser(editorId)
      return toDeadline(checked<DeadlineRow>(await db.from('deadlines')
        .insert({
          ...deadlineFields(input),
          course_id: input.courseId,
          audience: input.audience ?? 'group',
          audience_user_id: input.audience === 'user' ? editorId : null,
        }).select().single()))
    },
    async updateDeadline(editorId, deadlineId, patch) {
      await requireUser(editorId)
      const fields = deadlineFields(patch)
      if (Object.values(fields).every((value) => value === undefined)) throw new Error('Не указаны поля дедлайна')
      const query = db.from('deadlines').update(fields).eq('id', deadlineId)
      if (patch.courseId !== undefined) query.eq('course_id', patch.courseId)
      return toDeadline(checked<DeadlineRow>(await query.select().single()))
    },
    async deleteDeadline(editorId, deadlineId) {
      await requireUser(editorId)
      checked(await db.from('deadlines').delete().eq('id', deadlineId))
    },
    async listAssessmentDeadlineLinks(assessmentIds, userId) {
      await requireUser(userId)
      if (assessmentIds.length === 0) return []
      return checked<AssessmentDeadlineRow[]>(
        await db.from('assessment_deadlines').select().in('assessment_id', assessmentIds),
      ).map(toAssessmentDeadlineLink)
    },
    async linkAssessmentDeadline(editorId, assessmentId, deadlineId, role: AssessmentDeadlineRole = 'primary') {
      await requireUser(editorId)
      return toAssessmentDeadlineLink(checked<AssessmentDeadlineRow>(
        await db.rpc('set_assessment_deadline_link', {
          p_assessment: assessmentId, p_deadline: deadlineId, p_role: role,
        }).single(),
      ))
    },
    async unlinkAssessmentDeadline(editorId, assessmentId, deadlineId) {
      await requireUser(editorId)
      checked(await db.from('assessment_deadlines').delete()
        .eq('assessment_id', assessmentId).eq('deadline_id', deadlineId))
    },
    async syncAssessmentPrimaryDueDate(editorId, assessmentId, dueDate) {
      await requireUser(editorId)
      const assessment = toAssessment(checked<AssessmentRow>(
        await db.from('assessments').select().eq('id', assessmentId).single(),
      ))
      const links = checked<AssessmentDeadlineRow[]>(
        await db.from('assessment_deadlines').select()
          .eq('assessment_id', assessmentId).eq('role', 'primary'),
      )
      const primary = links[0] ?? null
      if (dueDate === null) {
        if (!primary) return null
        checked(await db.from('assessment_deadlines').delete()
          .eq('assessment_id', assessmentId).eq('deadline_id', primary.deadline_id))
        const remaining = checked<AssessmentDeadlineRow[]>(
          await db.from('assessment_deadlines').select().eq('deadline_id', primary.deadline_id),
        )
        if (remaining.length === 0) {
          checked(await db.from('deadlines').delete().eq('id', primary.deadline_id))
        }
        return null
      }
      if (primary) {
        return toDeadline(checked<DeadlineRow>(await db.from('deadlines')
          .update({ due_date: dueDate })
          .eq('id', primary.deadline_id)
          .select()
          .single()))
      }
      const deadline = toDeadline(checked<DeadlineRow>(await db.from('deadlines').insert({
        course_id: assessment.courseId,
        title: assessment.title,
        due_date: dueDate,
        source_note: assessment.sourceNote,
        source_url: assessment.sourceUrl,
      }).select().single()))
      checked(await db.from('assessment_deadlines').insert({
        assessment_id: assessmentId,
        deadline_id: deadline.id,
        role: 'primary',
      }))
      return deadline
    },
    async getGoal(userId, courseId) {
      await requireUser(userId)
      const row = checked<GoalRow | null>(await db.from('user_course_goals').select()
        .eq('user_id', userId).eq('course_id', courseId).maybeSingle())
      return row && toGoal(row)
    },
    async upsertGoal(userId, courseId, targetScore) {
      await requireUser(userId)
      scoreSchema.parse(targetScore)
      return toGoal(checked<GoalRow>(await db.from('user_course_goals')
        .upsert({ user_id: userId, course_id: courseId, target_score: targetScore }).select().single()))
    },
    async listAssessmentStates(userId, assessmentIds) {
      await requireUser(userId)
      if (assessmentIds.length === 0) return []
      return checked<StateRow[]>(await db.from('user_assessment_state').select()
        .eq('user_id', userId).in('assessment_id', assessmentIds)).map(toState)
    },
    async upsertAssessmentState(userId, state) {
      await requireUser(userId)
      scoreSchema.nullable().parse(state.actualScore)
      scoreSchema.nullable().parse(state.expectedScore)
      validateMinutes(state.effortMinutesOverride)
      validateMinutes(state.remainingMinutes)
      return toState(checked<StateRow>(await db.from('user_assessment_state').upsert({
        user_id: userId,
        assessment_id: state.assessmentId,
        status: state.status,
        actual_score: state.actualScore,
        expected_score: state.expectedScore,
        effort_minutes_override: state.effortMinutesOverride,
        remaining_minutes: state.remainingMinutes,
        updated_at: state.updatedAt ?? new Date().toISOString(),
      }).select().single()))
    },
    async listCapacity(userId, fromDate, toDate) {
      await requireUser(userId)
      return checked<CapacityRow[]>(await db.from('study_capacity').select()
        .eq('user_id', userId).gte('date', fromDate).lte('date', toDate).order('date')).map(toCapacity)
    },
    async upsertCapacity(userId, date, availableMinutes) {
      await requireUser(userId)
      availableMinutesSchema.parse(availableMinutes)
      return toCapacity(checked<CapacityRow>(await db.from('study_capacity')
        .upsert({ user_id: userId, date, available_minutes: availableMinutes }).select().single()))
    },
    async listCourseReviews(courseId, userId) {
      await requireUser(userId)
      return checked<CourseReviewRow[]>(
        await db.from('course_reviews').select().eq('course_id', courseId).order('created_at', { ascending: false }),
      ).map(toCourseReview)
    },
    async upsertCourseReview(authorId, input) {
      await requireUser(authorId)
      const fields = reviewFields(input)
      if (
        (fields.effort_minutes === undefined || fields.effort_minutes === null)
        && (fields.difficulty === undefined || fields.difficulty === null)
        && (fields.comment === undefined || fields.comment === null)
      ) {
        throw new Error('Укажите трудозатраты, сложность или комментарий')
      }
      const payload = {
        assessment_id: fields.assessment_id,
        effort_minutes: fields.effort_minutes ?? null,
        difficulty: fields.difficulty ?? null,
        comment: fields.comment ?? null,
      }
      if (input.id) {
        return toCourseReview(checked<CourseReviewRow>(await db.from('course_reviews')
          .update(payload)
          .eq('id', input.id)
          .eq('author_id', authorId)
          .select()
          .single()))
      }
      let existingQuery = db.from('course_reviews').select()
        .eq('author_id', authorId)
        .eq('course_id', fields.course_id)
      existingQuery = fields.assessment_id === null
        ? existingQuery.is('assessment_id', null)
        : existingQuery.eq('assessment_id', fields.assessment_id)
      const existing = checked<CourseReviewRow | null>(await existingQuery.maybeSingle())
      if (existing) {
        return toCourseReview(checked<CourseReviewRow>(await db.from('course_reviews')
          .update(payload)
          .eq('id', existing.id)
          .eq('author_id', authorId)
          .select()
          .single()))
      }
      return toCourseReview(checked<CourseReviewRow>(await db.from('course_reviews')
        .insert({
          author_id: authorId,
          course_id: fields.course_id,
          ...payload,
        })
        .select()
        .single()))
    },
    async deleteCourseReview(authorId, reviewId) {
      await requireUser(authorId)
      checked(await db.from('course_reviews').delete().eq('id', reviewId).eq('author_id', authorId))
    },
  }
}
