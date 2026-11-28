import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdssRepository, UpsertAssessmentInput, UpsertCourseInput } from './repositories'
import type { Assessment, Course, GroupMember, Profile, StudyCapacity, StudyGroup, UserAssessmentState, UserCourseGoal } from '@/domain/types'
import { getSupabase } from '@/lib/supabase'
import { availableMinutesSchema, scoreSchema, weightBpsSchema } from '@/domain/validation'
import { validateMinutes } from './repository-validation'

interface ProfileRow {
  id: string
  display_name: string
  created_at: string
}

interface GroupRow {
  id: string
  name: string
  academic_year: string
  owner_id: string
  created_at: string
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
  title: string
  weight_bps: number
  due_date: string | null
  is_required: boolean
  blocking_min_score: number | null
  default_effort_minutes: number | null
  source_note: string | null
  source_url: string | null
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

function checked<T>(result: { data: unknown; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    // Keep constraint details and personal payloads out of user-facing errors.
    if (result.error.code === '22023' || result.error.code === '42501') {
      const safeMessages = [
        'Войдите в аккаунт',
        'Группа не найдена',
        'Выберите учебный год',
        'Проверьте введённые данные',
        'Изменять группу может только владелец или редактор',
      ]
      throw new Error(safeMessages.includes(result.error.message) ? result.error.message : 'Нет доступа для этой операции')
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

function toGroup(row: GroupRow): StudyGroup {
  return { id: row.id, name: row.name, academicYear: row.academic_year, ownerId: row.owner_id, createdAt: row.created_at }
}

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
    title: row.title,
    weightBps: row.weight_bps,
    dueDate: row.due_date,
    isRequired: row.is_required,
    blockingMinScore: row.blocking_min_score,
    defaultEffortMinutes: row.default_effort_minutes,
    sourceNote: row.source_note,
    sourceUrl: row.source_url,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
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

function courseFields(input: Partial<UpsertCourseInput>) {
  scoreSchema.optional().parse(input.passingScore)
  return {
    title: input.title,
    course_key: input.courseKey,
    term: input.term,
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
    title: input.title,
    weight_bps: input.weightBps,
    due_date: input.dueDate,
    is_required: input.isRequired,
    blocking_min_score: input.blockingMinScore,
    default_effort_minutes: input.defaultEffortMinutes,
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
    async listMyGroups(userId) {
      await requireUser(userId)
      const rows = checked<GroupRow[]>(await db.from('study_groups')
        .select('*,group_members!inner(user_id)').eq('group_members.user_id', userId).order('created_at'))
      return rows.map(toGroup)
    },
    async listJoinableGroups(userId) {
      await requireUser(userId)
      const [allGroups, mine] = await Promise.all([
        checked<GroupRow[]>(await db.from('study_groups').select().order('name').order('id')),
        checked<{ group_id: string }[]>(await db.from('group_members').select('group_id').eq('user_id', userId)),
      ])
      const memberIds = new Set(mine.map((row) => row.group_id))
      return allGroups.filter((row) => !memberIds.has(row.id)).map(toGroup)
    },
    async createGroup(userId, input) {
      await requireUser(userId)
      const result = checked<{ group: GroupRow }>(await db.rpc('create_group', {
        p_name: input.name, p_academic_year: input.academicYear,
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
    async updateGroup(userId, groupId, input) {
      await requireUser(userId)
      const result = checked<{ group: GroupRow }>(await db.rpc('update_group', {
        p_group_id: groupId,
        p_name: input.name,
        p_academic_year: input.academicYear,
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
        .order('due_date', { nullsFirst: false }).order('id')).map(toAssessment)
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
  }
}
