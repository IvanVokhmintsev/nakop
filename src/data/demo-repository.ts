import { requireAdmissionYear, requireSpecialtyName } from '@/domain/admission-year'
import type {
  Assessment,
  Course,
  GroupMember,
  Profile,
  ProgramCohort,
  Specialty,
  StudyCapacity,
  StudyGroup,
  UserAssessmentState,
  UserCourseGoal,
} from '@/domain/types'
import { assessmentStatusSchema, availableMinutesSchema, httpUrlSchema, scoreSchema, weightBpsSchema } from '@/domain/validation'
import type { AdssRepository, CreateGroupInput } from './repositories'
import { validateMinutes } from './repository-validation'

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001'
const specialtyId = '00000000-0000-4000-8000-000000000010'
const cohortId = '00000000-0000-4000-8000-000000000011'
const groupId = '00000000-0000-4000-8000-000000000002'
const courseId = '00000000-0000-4000-8000-000000000003'
const storageKey = 'adss-demo-v5'

interface DemoData {
  profiles: Record<string, Profile>
  specialties: Specialty[]
  cohorts: ProgramCohort[]
  groups: StudyGroup[]
  members: GroupMember[]
  courses: Course[]
  assessments: Assessment[]
  goals: UserCourseGoal[]
  states: UserAssessmentState[]
  capacity: StudyCapacity[]
}

function initialData(): DemoData {
  const createdAt = new Date().toISOString()
  const audit = { updatedBy: DEMO_USER_ID, updatedAt: createdAt }
  const source = { sourceNote: 'Синтетические демо-данные', sourceUrl: null }
  return {
    profiles: {
      [DEMO_USER_ID]: { id: DEMO_USER_ID, displayName: 'Демо-студент', createdAt },
    },
    specialties: [{ id: specialtyId, name: 'Менеджмент (демо)', code: 'DEMO-MGT' }],
    cohorts: [{ id: cohortId, specialtyId, admissionYear: 2024 }],
    groups: [{
      id: groupId,
      name: 'Демо ВШБ',
      cohortId,
      specialtyId,
      specialtyName: 'Менеджмент (демо)',
      admissionYear: 2024,
      ownerId: DEMO_USER_ID,
      createdAt,
    }],
    members: [{ groupId, userId: DEMO_USER_ID, role: 'owner', joinedAt: createdAt }],
    courses: [{
      id: courseId, groupId, title: 'Демо: анализ данных', courseKey: 'demo-data-analysis',
      term: '2026/2027', teacherName: null, passingScore: 4, gradingSupported: true,
      gradingNote: null, ...source, ...audit,
    }],
    assessments: (() => {
      const homeworkId = '00000000-0000-4000-8000-000000000004'
      const top = [
        {
          id: homeworkId,
          title: 'Домашние задания',
          weightBps: 3000,
          defaultEffortMinutes: null,
          blockingMinScore: null,
          dueDate: null as string | null,
          parentId: null as string | null,
          isRequired: true,
        },
        {
          id: '00000000-0000-4000-8000-000000000005',
          title: 'Контрольная',
          weightBps: 3000,
          defaultEffortMinutes: 60,
          blockingMinScore: null,
          dueDate: '2026-11-30',
          parentId: null,
          isRequired: true,
        },
        {
          id: '00000000-0000-4000-8000-000000000006',
          title: 'Экзамен',
          weightBps: 4000,
          defaultEffortMinutes: 120,
          blockingMinScore: 4,
          dueDate: '2026-12-20',
          parentId: null,
          isRequired: true,
        },
      ]
      const subtasks = [
        {
          id: '00000000-0000-4000-8000-000000000007',
          title: 'ДЗ-1',
          weightBps: 4000,
          defaultEffortMinutes: 90,
          blockingMinScore: null,
          dueDate: '2026-11-29',
          parentId: homeworkId,
          isRequired: true,
        },
        {
          id: '00000000-0000-4000-8000-000000000008',
          title: 'ДЗ-2',
          weightBps: 3000,
          defaultEffortMinutes: 90,
          blockingMinScore: null,
          dueDate: '2026-12-03',
          parentId: homeworkId,
          isRequired: true,
        },
        {
          id: '00000000-0000-4000-8000-000000000009',
          title: 'ДЗ-3',
          weightBps: 3000,
          defaultEffortMinutes: 120,
          blockingMinScore: null,
          dueDate: '2026-12-10',
          parentId: homeworkId,
          isRequired: true,
        },
      ]
      return [...top, ...subtasks].map((assessment) => ({
        courseId,
        ...assessment,
        ...source,
        ...audit,
      }))
    })(),
    goals: [],
    states: [],
    capacity: [],
  }
}

function requireUserId(id: string) {
  if (!id.trim()) throw new Error('Войдите в аккаунт')
}

function requireRecord<T>(record: T | undefined): T {
  if (!record) throw new Error('Запись недоступна')
  return record
}

function replace<T>(rows: T[], item: T, matches: (row: T) => boolean): T {
  const index = rows.findIndex(matches)
  if (index === -1) rows.push(item)
  else rows[index] = item
  return item
}

function requiredText(value: string, max = Infinity) {
  const text = value.trim()
  if (!text || [...text].length > max) throw new Error('Проверьте введённый текст')
  return text
}

function validDate(value: string) {
  const date = new Date(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) ||
      value.startsWith('0000-') || date.toISOString().slice(0, 10) !== value) {
    throw new Error('Укажите календарную дату в формате ГГГГ-ММ-ДД')
  }
}

function audit(userId = DEMO_USER_ID) {
  return { updatedBy: userId, updatedAt: new Date().toISOString() }
}

function validateCourse(course: Course) {
  requiredText(course.title)
  requiredText(course.term)
  scoreSchema.parse(course.passingScore)
  if (course.sourceUrl !== null) httpUrlSchema.parse(course.sourceUrl)
  return course
}

function assertValidParent(existing: Assessment[], assessment: Assessment) {
  if (assessment.parentId === null) return
  if (assessment.parentId === assessment.id) throw new Error('Проверьте введённые данные')
  const parent = existing.find((item) => item.id === assessment.parentId)
  if (!parent || parent.courseId !== assessment.courseId) throw new Error('Проверьте введённые данные')
  if (parent.parentId !== null) throw new Error('Подзадача может быть только у элемента верхнего уровня')
}

function validateAssessment(assessment: Assessment) {
  requiredText(assessment.title)
  weightBpsSchema.parse(assessment.weightBps)
  if (assessment.dueDate !== null) validDate(assessment.dueDate)
  if (assessment.blockingMinScore !== null) scoreSchema.parse(assessment.blockingMinScore)
  if (assessment.sourceUrl !== null) httpUrlSchema.parse(assessment.sourceUrl)
  validateMinutes(assessment.defaultEffortMinutes)
  return assessment
}

function mergeDefined<T extends object>(current: T, patch: Partial<T>): T {
  return { ...current, ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) }
}

function ensureProfile(data: DemoData, userId: string) {
  if (!data.profiles[userId]) {
    data.profiles[userId] = {
      id: userId,
      displayName: 'Студент',
      createdAt: new Date().toISOString(),
    }
  }
  return data.profiles[userId]!
}

function memberOf(data: DemoData, groupIdValue: string, userId: string) {
  return data.members.find((member) => member.groupId === groupIdValue && member.userId === userId)
}

function requireEditor(data: DemoData, groupIdValue: string, userId: string) {
  const membership = memberOf(data, groupIdValue, userId)
  if (!membership || (membership.role !== 'owner' && membership.role !== 'editor')) {
    throw new Error('Нет доступа для этой операции')
  }
  return membership
}

function resolveCohort(data: DemoData, input: CreateGroupInput): { specialty: Specialty; cohort: ProgramCohort } {
  const admissionYear = requireAdmissionYear(input.admissionYear)
  let specialty: Specialty | undefined
  if (input.specialtyId) {
    specialty = data.specialties.find((item) => item.id === input.specialtyId)
    if (!specialty) throw new Error('Специальность не найдена')
  } else {
    const name = requireSpecialtyName(input.specialtyName ?? '')
    specialty = data.specialties.find((item) => item.name === name)
    if (!specialty) {
      specialty = { id: crypto.randomUUID(), name, code: null }
      data.specialties.push(specialty)
    }
  }
  let cohort = data.cohorts.find(
    (item) => item.specialtyId === specialty!.id && item.admissionYear === admissionYear,
  )
  if (!cohort) {
    cohort = { id: crypto.randomUUID(), specialtyId: specialty.id, admissionYear }
    data.cohorts.push(cohort)
  }
  return { specialty, cohort }
}

function toGroup(
  base: Omit<StudyGroup, 'specialtyId' | 'specialtyName' | 'admissionYear'>,
  specialty: Specialty,
  cohort: ProgramCohort,
): StudyGroup {
  return {
    ...base,
    cohortId: cohort.id,
    specialtyId: specialty.id,
    specialtyName: specialty.name,
    admissionYear: cohort.admissionYear,
  }
}

export function createDemoRepository(storage: Storage = localStorage): AdssRepository {
  const seed = initialData()
  function read(): DemoData {
    const stored = storage.getItem(storageKey)
    return stored === null ? structuredClone(seed) : JSON.parse(stored) as DemoData
  }

  function change<T>(update: (data: DemoData) => T): T {
    const data = read()
    const result = update(data)
    storage.setItem(storageKey, JSON.stringify(data))
    return result
  }

  return {
    async getProfile(userId) {
      requireUserId(userId)
      return read().profiles[userId] ?? null
    },
    async upsertProfile(profile) {
      requireUserId(profile.id)
      return change((data) => {
        const current = ensureProfile(data, profile.id)
        current.displayName = requiredText(profile.displayName, 120)
        return current
      })
    },
    async listSpecialties() {
      return [...read().specialties].sort((a, b) => a.name.localeCompare(b.name, 'ru') || a.id.localeCompare(b.id))
    },
    async listMyGroups(userId) {
      requireUserId(userId)
      const data = read()
      const ids = new Set(data.members.filter((member) => member.userId === userId).map((member) => member.groupId))
      return data.groups.filter((group) => ids.has(group.id))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
    },
    async listJoinableGroups(userId) {
      requireUserId(userId)
      const data = read()
      const ids = new Set(data.members.filter((member) => member.userId === userId).map((member) => member.groupId))
      return data.groups.filter((group) => !ids.has(group.id))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru') || a.id.localeCompare(b.id))
    },
    async createGroup(userId, input) {
      requireUserId(userId)
      const name = requiredText(input.name, 120)
      return change((data) => {
        ensureProfile(data, userId)
        const { specialty, cohort } = resolveCohort(data, input)
        const group = toGroup({
          id: crypto.randomUUID(),
          name,
          cohortId: cohort.id,
          ownerId: userId,
          createdAt: new Date().toISOString(),
        }, specialty, cohort)
        data.groups.push(group)
        data.members.push({ groupId: group.id, userId, role: 'owner', joinedAt: group.createdAt })
        return { group }
      })
    },
    async joinGroup(userId, joinGroupId) {
      requireUserId(userId)
      return change((data) => {
        ensureProfile(data, userId)
        const group = requireRecord(data.groups.find((item) => item.id === joinGroupId))
        const existing = memberOf(data, group.id, userId)
        if (!existing) {
          data.members.push({
            groupId: group.id,
            userId,
            role: 'student',
            joinedAt: new Date().toISOString(),
          })
        }
        const membership = requireRecord(memberOf(data, group.id, userId))
        return { group, membership }
      })
    },
    async updateGroup(userId, targetGroupId, input) {
      requireUserId(userId)
      const name = requiredText(input.name, 120)
      return change((data) => {
        requireEditor(data, targetGroupId, userId)
        const current = requireRecord(data.groups.find((item) => item.id === targetGroupId))
        const { specialty, cohort } = resolveCohort(data, input)
        const group = toGroup({
          id: current.id,
          name,
          cohortId: cohort.id,
          ownerId: current.ownerId,
          createdAt: current.createdAt,
        }, specialty, cohort)
        return replace(data.groups, group, (row) => row.id === targetGroupId)
      })
    },
    async getMembership(targetGroupId, userId) {
      return memberOf(read(), targetGroupId, userId) ?? null
    },
    async listMembers(targetGroupId) {
      return read().members.filter((member) => member.groupId === targetGroupId)
        .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.userId.localeCompare(b.userId))
    },
    async listCourses(targetGroupId) {
      return read().courses.filter((course) => course.groupId === targetGroupId)
        .sort((a, b) => a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id))
    },
    async createCourse(editorId, input) {
      requireUserId(editorId)
      const course = validateCourse({
        id: crypto.randomUUID(), groupId: input.groupId, title: input.title, term: input.term,
        passingScore: input.passingScore, gradingSupported: input.gradingSupported,
        courseKey: input.courseKey ?? null, teacherName: input.teacherName ?? null,
        gradingNote: input.gradingNote ?? null, sourceNote: input.sourceNote ?? null,
        sourceUrl: input.sourceUrl ?? null, ...audit(editorId),
      })
      return change((data) => {
        requireEditor(data, course.groupId, editorId)
        requireRecord(data.groups.find((group) => group.id === course.groupId))
        data.courses.push(course)
        return course
      })
    },
    async updateCourse(editorId, targetCourseId, { groupId: nextGroupId, ...patch }) {
      requireUserId(editorId)
      return change((data) => {
        const current = requireRecord(data.courses.find((course) => course.id === targetCourseId))
        requireEditor(data, current.groupId, editorId)
        if (nextGroupId !== undefined && nextGroupId !== current.groupId) throw new Error('Нельзя перенести курс в другую группу')
        if (Object.values(patch).every((value) => value === undefined)) throw new Error('Не указаны поля курса')
        const course = validateCourse({ ...mergeDefined(current, patch), ...audit(editorId) })
        return replace(data.courses, course, (row) => row.id === targetCourseId)
      })
    },
    async listAssessments(targetCourseId) {
      return read().assessments.filter((assessment) => assessment.courseId === targetCourseId)
        .sort((a, b) => (a.dueDate ?? '99999').localeCompare(b.dueDate ?? '99999') || a.id.localeCompare(b.id))
    },
    async createAssessment(editorId, input) {
      requireUserId(editorId)
      const assessment = validateAssessment({
        id: crypto.randomUUID(),
        courseId: input.courseId,
        parentId: input.parentId ?? null,
        title: input.title,
        weightBps: input.weightBps,
        isRequired: input.isRequired,
        dueDate: input.dueDate ?? null,
        blockingMinScore: input.blockingMinScore ?? null,
        defaultEffortMinutes: input.defaultEffortMinutes ?? null,
        sourceNote: input.sourceNote ?? null,
        sourceUrl: input.sourceUrl ?? null,
        ...audit(editorId),
      })
      return change((data) => {
        const course = requireRecord(data.courses.find((item) => item.id === assessment.courseId))
        requireEditor(data, course.groupId, editorId)
        assertValidParent(data.assessments, assessment)
        data.assessments.push(assessment)
        return assessment
      })
    },
    async updateAssessment(editorId, assessmentId, { courseId: nextCourseId, ...patch }) {
      requireUserId(editorId)
      return change((data) => {
        const current = requireRecord(data.assessments.find((assessment) => assessment.id === assessmentId))
        const course = requireRecord(data.courses.find((item) => item.id === current.courseId))
        requireEditor(data, course.groupId, editorId)
        if (nextCourseId !== undefined && nextCourseId !== current.courseId) throw new Error('Нельзя перенести задание в другой курс')
        if (Object.values(patch).every((value) => value === undefined)) throw new Error('Не указаны поля задания')
        const assessment = validateAssessment({ ...mergeDefined(current, patch), ...audit(editorId) })
        assertValidParent(
          data.assessments.filter((row) => row.id !== assessmentId),
          assessment,
        )
        return replace(data.assessments, assessment, (row) => row.id === assessmentId)
      })
    },
    async getGoal(userId, targetCourseId) {
      requireUserId(userId)
      return read().goals.find((goal) => goal.userId === userId && goal.courseId === targetCourseId) ?? null
    },
    async upsertGoal(userId, targetCourseId, targetScore) {
      requireUserId(userId)
      scoreSchema.parse(targetScore)
      return change((data) => {
        requireRecord(data.courses.find((course) => course.id === targetCourseId))
        return replace(
          data.goals,
          { userId, courseId: targetCourseId, targetScore },
          (goal) => goal.userId === userId && goal.courseId === targetCourseId,
        )
      })
    },
    async listAssessmentStates(userId, assessmentIds) {
      requireUserId(userId)
      const ids = new Set(assessmentIds)
      return read().states.filter((state) => state.userId === userId && ids.has(state.assessmentId))
    },
    async upsertAssessmentState(userId, state) {
      requireUserId(userId)
      assessmentStatusSchema.parse(state.status)
      scoreSchema.nullable().parse(state.actualScore)
      scoreSchema.nullable().parse(state.expectedScore)
      validateMinutes(state.effortMinutesOverride)
      validateMinutes(state.remainingMinutes)
      const validActualScore = state.status === 'graded' ? state.actualScore !== null
        : state.status === 'missed' ? state.actualScore === 0 : state.actualScore === null
      if (!validActualScore) throw new Error('Фактический балл не соответствует статусу задания')
      const entry = { ...state, userId, updatedAt: new Date(state.updatedAt ?? Date.now()).toISOString() }
      return change((data) => {
        requireRecord(data.assessments.find((assessment) => assessment.id === state.assessmentId))
        return replace(
          data.states,
          entry,
          (row) => row.userId === userId && row.assessmentId === state.assessmentId,
        )
      })
    },
    async listCapacity(userId, fromDate, toDate) {
      requireUserId(userId)
      validDate(fromDate)
      validDate(toDate)
      return read().capacity.filter((entry) => entry.userId === userId && entry.date >= fromDate && entry.date <= toDate)
        .sort((a, b) => a.date.localeCompare(b.date))
    },
    async upsertCapacity(userId, date, availableMinutes) {
      requireUserId(userId)
      validDate(date)
      availableMinutesSchema.parse(availableMinutes)
      return change((data) => replace(
        data.capacity,
        { userId, date, availableMinutes },
        (entry) => entry.userId === userId && entry.date === date,
      ))
    },
  }
}
