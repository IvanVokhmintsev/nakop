import { requireAdmissionYear, requireSpecialtyName } from '@/domain/admission-year'
import { requireHseModules } from '@/domain/hse-modules'
import type {
  Assessment,
  AssessmentDeadlineLink,
  AssessmentDeadlineRole,
  Course,
  CourseReview,
  Deadline,
  GroupMember,
  Profile,
  ProgramCohort,
  Specialty,
  StudyCapacity,
  StudyGroup,
  UserAssessmentState,
  UserCourseGoal,
} from '@/domain/types'
import {
  assessmentStatusSchema,
  availableMinutesSchema,
  difficultySchema,
  effortMinutesSchema,
  httpUrlSchema,
  scoreSchema,
  weightBpsSchema,
} from '@/domain/validation'
import {
  BI4_ADMISSION_YEAR,
  BI4_COHORT_ID,
  BI4_COURSES,
  BI4_GRADING_NOTE,
  BI4_GROUP_ID,
  BI4_GROUP_NAME,
  BI4_SOURCE_NOTE,
  BI4_SPECIALTY_CODE,
  BI4_SPECIALTY_ID,
  BI4_SPECIALTY_NAME,
  BI4_TERM,
} from './bi4-demo-seed'
import type { AdssRepository, CohortSelection, UpsertCourseReviewInput } from './repositories'
import { validateMinutes } from './repository-validation'

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001'
/** Synthetic past reviewers — demo-only identities, not login accounts. */
const DEMO_REVIEWER_A = '00000000-0000-4000-8000-0000000000a1'
const DEMO_REVIEWER_B = '00000000-0000-4000-8000-0000000000a2'
const DEMO_REVIEWER_C = '00000000-0000-4000-8000-0000000000a3'
const storageKey = 'adss-demo-v10'

interface DemoData {
  profiles: Record<string, Profile>
  specialties: Specialty[]
  cohorts: ProgramCohort[]
  cohortMembers: { cohortId: string; userId: string }[]
  groups: StudyGroup[]
  members: GroupMember[]
  courses: Course[]
  assessments: Assessment[]
  deadlines: Deadline[]
  assessmentDeadlines: AssessmentDeadlineLink[]
  goals: UserCourseGoal[]
  states: UserAssessmentState[]
  capacity: StudyCapacity[]
  reviews: CourseReview[]
}

function initialData(): DemoData {
  const createdAt = '2026-09-01T00:00:00.000Z'
  const audit = { updatedBy: DEMO_USER_ID, updatedAt: createdAt }
  return {
    profiles: {
      [DEMO_USER_ID]: { id: DEMO_USER_ID, displayName: 'Демо-студент', createdAt },
    },
    specialties: [{ id: BI4_SPECIALTY_ID, name: BI4_SPECIALTY_NAME, code: BI4_SPECIALTY_CODE }],
    cohorts: [{ id: BI4_COHORT_ID, specialtyId: BI4_SPECIALTY_ID, admissionYear: BI4_ADMISSION_YEAR }],
    cohortMembers: [{ cohortId: BI4_COHORT_ID, userId: DEMO_USER_ID }],
    groups: [{
      id: BI4_GROUP_ID,
      name: BI4_GROUP_NAME,
      cohortId: BI4_COHORT_ID,
      specialtyId: BI4_SPECIALTY_ID,
      specialtyName: BI4_SPECIALTY_NAME,
      admissionYear: BI4_ADMISSION_YEAR,
      ownerId: DEMO_USER_ID,
      createdAt,
    }],
    members: [{ groupId: BI4_GROUP_ID, userId: DEMO_USER_ID, role: 'owner', joinedAt: createdAt }],
    courses: BI4_COURSES.map((course) => ({
      id: course.id,
      groupId: BI4_GROUP_ID,
      title: course.title,
      courseKey: course.courseKey,
      term: BI4_TERM,
      modules: course.modules,
      teacherName: null,
      passingScore: 4,
      gradingSupported: true,
      gradingNote: BI4_GRADING_NOTE,
      sourceNote: BI4_SOURCE_NOTE,
      sourceUrl: course.sourceUrl,
      ...audit,
    })),
    assessments: BI4_COURSES.flatMap((course) => course.assessments.map((assessment) => ({
      id: assessment.id,
      courseId: course.id,
      parentId: null,
      title: assessment.title,
      weightBps: assessment.weightBps,
      module: assessment.module,
      isRequired: true,
      blockingMinScore: assessment.blockingMinScore,
      defaultEffortMinutes: null,
      sourceNote: BI4_SOURCE_NOTE,
      sourceUrl: course.sourceUrl,
      ...audit,
    }))),
    deadlines: BI4_COURSES.flatMap((course) => course.assessments.map((assessment) => ({
      id: `deadline-${assessment.id}`,
      audience: 'group' as const,
      audienceUserId: null,
      audienceCohortId: null,
      courseId: course.id,
      title: assessment.title,
      dueDate: assessment.dueDate,
      sourceNote: BI4_SOURCE_NOTE,
      sourceUrl: course.sourceUrl,
      ...audit,
    }))),
    assessmentDeadlines: BI4_COURSES.flatMap((course) => course.assessments.map((assessment) => ({
      assessmentId: assessment.id,
      deadlineId: `deadline-${assessment.id}`,
      role: 'primary' as const,
    }))),
    goals: [],
    states: [],
    capacity: [],
    // Synthetic «демо» reviews for UC-05 acceptance paths (0 / 1–2 / ≥3).
    reviews: [
      {
        id: '00000000-0000-4000-8000-000000000200',
        authorId: DEMO_REVIEWER_A,
        courseId: '00000000-0000-4000-8000-000000000031',
        assessmentId: null,
        effortMinutes: 180,
        difficulty: 4,
        comment: 'Демо: много чтения к семинарам, проект съедает декабрь.',
        createdAt: '2025-12-20T00:00:00.000Z',
      },
      {
        id: '00000000-0000-4000-8000-000000000201',
        authorId: DEMO_REVIEWER_B,
        courseId: '00000000-0000-4000-8000-000000000031',
        assessmentId: null,
        effortMinutes: 240,
        difficulty: 5,
        comment: 'Демо: экзамен жёсткий, но веса понятные.',
        createdAt: '2025-12-22T00:00:00.000Z',
      },
      {
        id: '00000000-0000-4000-8000-000000000202',
        authorId: DEMO_REVIEWER_C,
        courseId: '00000000-0000-4000-8000-000000000031',
        assessmentId: null,
        effortMinutes: 120,
        difficulty: 3,
        comment: 'Демо: при раннем старте проекта нагрузка терпимая.',
        createdAt: '2026-01-10T00:00:00.000Z',
      },
      {
        id: '00000000-0000-4000-8000-000000000203',
        authorId: DEMO_REVIEWER_A,
        courseId: '00000000-0000-4000-8000-000000000033',
        assessmentId: null,
        effortMinutes: 90,
        difficulty: 2,
        comment: 'Демо: один отзыв — мало данных.',
        createdAt: '2025-11-01T00:00:00.000Z',
      },
      {
        id: '00000000-0000-4000-8000-000000000204',
        authorId: DEMO_REVIEWER_A,
        courseId: '00000000-0000-4000-8000-000000000030',
        assessmentId: null,
        effortMinutes: 60,
        difficulty: 3,
        comment: 'Демо: два отзыва — всё ещё мало данных.',
        createdAt: '2025-10-15T00:00:00.000Z',
      },
      {
        id: '00000000-0000-4000-8000-000000000205',
        authorId: DEMO_REVIEWER_B,
        courseId: '00000000-0000-4000-8000-000000000030',
        assessmentId: null,
        effortMinutes: 100,
        difficulty: 4,
        comment: 'Демо: второй отзыв по менеджменту данных.',
        createdAt: '2025-10-18T00:00:00.000Z',
      },
    ],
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
  course.modules = requireHseModules(course.modules)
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
  if (assessment.module !== null) requireHseModules([assessment.module])
  if (assessment.blockingMinScore !== null) scoreSchema.parse(assessment.blockingMinScore)
  if (assessment.sourceUrl !== null) httpUrlSchema.parse(assessment.sourceUrl)
  validateMinutes(assessment.defaultEffortMinutes)
  return assessment
}

function validateDeadline(deadline: Deadline) {
  requiredText(deadline.title)
  validDate(deadline.dueDate)
  if (deadline.sourceUrl !== null) httpUrlSchema.parse(deadline.sourceUrl)
  return deadline
}

function requireAssessmentEditor(data: DemoData, assessmentId: string, editorId: string) {
  const assessment = requireRecord(data.assessments.find((item) => item.id === assessmentId))
  const course = requireRecord(data.courses.find((item) => item.id === assessment.courseId))
  requireEditor(data, course.groupId, editorId)
  return { assessment, course }
}

function canReadDeadline(data: DemoData, deadline: Deadline, userId: string): boolean {
  if (deadline.audience === 'cohort') {
    return deadline.audienceCohortId !== null && enrolledIn(data, userId, deadline.audienceCohortId)
  }
  const course = data.courses.find(item => item.id === deadline.courseId)
  return Boolean(course && memberOf(data, course.groupId, userId) &&
    (deadline.audience === 'group' || deadline.audience === 'user' && deadline.audienceUserId === userId))
}

function requireDeadlineEditor(data: DemoData, deadlineId: string, editorId: string) {
  const deadline = requireRecord(data.deadlines.find((item) => item.id === deadlineId))
  const course = requireRecord(data.courses.find((item) => item.id === deadline.courseId))
  if (!canReadDeadline(data, deadline, editorId)) throw new Error('Дедлайн недоступен')
  if (deadline.audience !== 'user') requireEditor(data, course.groupId, editorId)
  return { deadline, course }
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

function enrolledIn(data: DemoData, userId: string, cohortId: string): boolean {
  return data.cohortMembers.some(member => member.userId === userId && member.cohortId === cohortId)
}

function requireEnrollment(data: DemoData, userId: string, cohortId: string): void {
  if (!enrolledIn(data, userId, cohortId)) throw new Error('Сначала вступите в поток этой группы')
}

function resolveCohort(data: DemoData, input: CohortSelection): { specialty: Specialty; cohort: ProgramCohort } {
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
    if (stored === null) return structuredClone(seed)
    const data = JSON.parse(stored) as DemoData
    data.cohortMembers ??= data.members.flatMap(member => {
      const group = data.groups.find(item => item.id === member.groupId)
      return group ? [{ cohortId: group.cohortId, userId: member.userId }] : []
    })
    for (const deadline of data.deadlines) {
      deadline.audience ??= 'group'
      deadline.audienceUserId ??= null
      deadline.audienceCohortId ??= null
    }
    return data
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
    async listMyCohorts(userId) {
      requireUserId(userId)
      const data = read()
      return data.cohorts.filter(cohort => enrolledIn(data, userId, cohort.id)).map(cohort => ({
        ...cohort,
        specialtyName: requireRecord(data.specialties.find(item => item.id === cohort.specialtyId)).name,
      }))
    },
    async joinCohort(userId, input) {
      requireUserId(userId)
      return change(data => {
        ensureProfile(data, userId)
        const { cohort } = resolveCohort(data, input)
        if (!enrolledIn(data, userId, cohort.id)) data.cohortMembers.push({ userId, cohortId: cohort.id })
        return cohort.id
      })
    },
    async leaveCohort(userId, cohortId) {
      requireUserId(userId)
      change(data => {
        if (data.groups.some(group => group.cohortId === cohortId && memberOf(data, group.id, userId))) {
          throw new Error('Сначала выйдите из групп этого потока')
        }
        data.cohortMembers = data.cohortMembers.filter(member => member.userId !== userId || member.cohortId !== cohortId)
      })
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
      return data.groups.filter(group => !ids.has(group.id) && enrolledIn(data, userId, group.cohortId))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru') || a.id.localeCompare(b.id))
    },
    async createGroup(userId, input) {
      requireUserId(userId)
      const name = requiredText(input.name, 120)
      return change((data) => {
        ensureProfile(data, userId)
        const { specialty, cohort } = resolveCohort(data, input)
        requireEnrollment(data, userId, cohort.id)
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
        requireEnrollment(data, userId, group.cohortId)
        const existing = memberOf(data, group.id, userId)
        if (!existing) {
          data.members.push({
            groupId: group.id,
            userId,
            role: 'editor',
            joinedAt: new Date().toISOString(),
          })
        }
        const membership = requireRecord(memberOf(data, group.id, userId))
        return { group, membership }
      })
    },
    async leaveGroup(userId, groupId) {
      requireUserId(userId)
      change((data) => {
        const membership = memberOf(data, groupId, userId)
        if (!membership) throw new Error('Вы не состоите в этой группе')
        const remaining = data.members.filter(
          (member) => member.groupId === groupId && member.userId !== userId,
        )
        data.members = data.members.filter(
          (member) => !(member.groupId === groupId && member.userId === userId),
        )
        if (membership.role === 'owner' && remaining.length > 0) {
          const hasOwner = remaining.some((member) => member.role === 'owner')
          if (!hasOwner) {
            const successor = remaining
              .slice()
              .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.userId.localeCompare(b.userId))[0]!
            successor.role = 'owner'
            const group = requireRecord(data.groups.find((item) => item.id === groupId))
            group.ownerId = successor.userId
          }
        }
      })
    },
    async updateGroup(userId, targetGroupId, input) {
      requireUserId(userId)
      const name = requiredText(input.name, 120)
      return change((data) => {
        requireEditor(data, targetGroupId, userId)
        const current = requireRecord(data.groups.find((item) => item.id === targetGroupId))
        const { specialty, cohort } = resolveCohort(data, input)
        if (data.members.some(member => member.groupId === targetGroupId && !enrolledIn(data, member.userId, cohort.id))) {
          throw new Error('Все участники группы должны вступить в новый поток')
        }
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
        modules: input.modules ?? [],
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
        .sort((a, b) => a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id))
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
        module: input.module ?? null,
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
    async listCohortDeadlineEvents(userId) {
      const data = read()
      return data.deadlines.flatMap(deadline => {
        if (deadline.audience !== 'cohort' || !canReadDeadline(data, deadline, userId)) return []
        const course = requireRecord(data.courses.find(item => item.id === deadline.courseId))
        const group = requireRecord(data.groups.find(item => item.id === course.groupId))
        return [{
          deadlineId: deadline.id, title: deadline.title, dueDate: deadline.dueDate,
          sourceNote: deadline.sourceNote, sourceUrl: deadline.sourceUrl,
          courseId: course.id, courseTitle: course.title, groupId: group.id, groupName: group.name,
          canOpenCourse: Boolean(memberOf(data, group.id, userId)),
        }]
      })
    },
    async listDeadlines(targetCourseId, userId) {
      const data = read()
      return data.deadlines.filter(deadline =>
        deadline.courseId === targetCourseId && canReadDeadline(data, deadline, userId),
      )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id))
    },
    async createDeadline(editorId, input) {
      requireUserId(editorId)
      const audience = input.audience ?? 'group'
      if (!['group', 'user', 'cohort'].includes(audience)) throw new Error('Аудитория дедлайна недоступна')
      const deadline = validateDeadline({
        id: crypto.randomUUID(),
        audience,
        audienceUserId: audience === 'user' ? editorId : null,
        audienceCohortId: null,
        courseId: input.courseId,
        title: input.title,
        dueDate: input.dueDate,
        sourceNote: input.sourceNote ?? null,
        sourceUrl: input.sourceUrl ?? null,
        ...audit(editorId),
      })
      return change((data) => {
        const course = requireRecord(data.courses.find((item) => item.id === deadline.courseId))
        if (audience !== 'user') requireEditor(data, course.groupId, editorId)
        else if (!memberOf(data, course.groupId, editorId)) throw new Error('Дедлайн недоступен')
        if (audience === 'cohort') {
          deadline.audienceCohortId = requireRecord(data.groups.find(group => group.id === course.groupId)).cohortId
        }
        data.deadlines.push(deadline)
        return deadline
      })
    },
    async updateDeadline(editorId, deadlineId, { courseId: nextCourseId, ...patch }) {
      requireUserId(editorId)
      return change((data) => {
        const { deadline: current, course } = requireDeadlineEditor(data, deadlineId, editorId)
        if (nextCourseId !== undefined && nextCourseId !== current.courseId) {
          throw new Error('Нельзя перенести дедлайн в другой курс')
        }
        if (Object.values(patch).every((value) => value === undefined)) throw new Error('Не указаны поля дедлайна')
        void course
        const deadline = validateDeadline({
          ...mergeDefined(current, patch),
          audience: current.audience,
          audienceUserId: current.audienceUserId,
          audienceCohortId: current.audienceCohortId,
          ...audit(editorId),
        })
        return replace(data.deadlines, deadline, (row) => row.id === deadlineId)
      })
    },
    async deleteDeadline(editorId, deadlineId) {
      requireUserId(editorId)
      change((data) => {
        requireDeadlineEditor(data, deadlineId, editorId)
        data.deadlines = data.deadlines.filter((row) => row.id !== deadlineId)
        data.assessmentDeadlines = data.assessmentDeadlines.filter((row) => row.deadlineId !== deadlineId)
        return null
      })
    },
    async listAssessmentDeadlineLinks(assessmentIds, userId) {
      const data = read()
      const ids = new Set(assessmentIds)
      const visible = new Set(data.deadlines.filter(deadline => canReadDeadline(data, deadline, userId)).map(deadline => deadline.id))
      return data.assessmentDeadlines.filter(link => ids.has(link.assessmentId) && visible.has(link.deadlineId))
    },
    async linkAssessmentDeadline(editorId, assessmentId, deadlineId, role: AssessmentDeadlineRole = 'primary') {
      requireUserId(editorId)
      return change((data) => {
        const { assessment } = requireAssessmentEditor(data, assessmentId, editorId)
        const deadline = requireRecord(data.deadlines.find((item) => item.id === deadlineId))
        if (deadline.audience !== 'group') throw new Error('К работам привязываются общие сроки')
        if (deadline.courseId !== assessment.courseId) {
          throw new Error('Дедлайн и элемент контроля должны быть в одном курсе')
        }
        if (role === 'primary') {
          data.assessmentDeadlines = data.assessmentDeadlines.filter(
            (row) => !(row.assessmentId === assessmentId && row.role === 'primary' && row.deadlineId !== deadlineId),
          )
        }
        const link: AssessmentDeadlineLink = { assessmentId, deadlineId, role }
        return replace(
          data.assessmentDeadlines,
          link,
          (row) => row.assessmentId === assessmentId && row.deadlineId === deadlineId,
        )
      })
    },
    async unlinkAssessmentDeadline(editorId, assessmentId, deadlineId) {
      requireUserId(editorId)
      change((data) => {
        requireAssessmentEditor(data, assessmentId, editorId)
        data.assessmentDeadlines = data.assessmentDeadlines.filter(
          (row) => !(row.assessmentId === assessmentId && row.deadlineId === deadlineId),
        )
        return null
      })
    },
    async syncAssessmentPrimaryDueDate(editorId, assessmentId, dueDate) {
      requireUserId(editorId)
      if (dueDate !== null) validDate(dueDate)
      return change((data) => {
        const { assessment } = requireAssessmentEditor(data, assessmentId, editorId)
        const primaryLink = data.assessmentDeadlines.find(
          (row) => row.assessmentId === assessmentId && row.role === 'primary',
        )
        if (dueDate === null) {
          if (!primaryLink) return null
          data.assessmentDeadlines = data.assessmentDeadlines.filter(
            (row) => !(row.assessmentId === assessmentId && row.deadlineId === primaryLink.deadlineId),
          )
          const stillLinked = data.assessmentDeadlines.some((row) => row.deadlineId === primaryLink.deadlineId)
          if (!stillLinked) {
            data.deadlines = data.deadlines.filter((row) => row.id !== primaryLink.deadlineId)
          }
          return null
        }
        if (primaryLink) {
          const current = requireRecord(data.deadlines.find((row) => row.id === primaryLink.deadlineId))
          const deadline = validateDeadline({
            ...current,
            dueDate,
            title: current.title || assessment.title,
            ...audit(editorId),
          })
          return replace(data.deadlines, deadline, (row) => row.id === deadline.id)
        }
        const deadline = validateDeadline({
          id: crypto.randomUUID(),
          courseId: assessment.courseId,
          audience: 'group',
          audienceUserId: null,
          audienceCohortId: null,
          title: assessment.title,
          dueDate,
          sourceNote: assessment.sourceNote,
          sourceUrl: assessment.sourceUrl,
          ...audit(editorId),
        })
        data.deadlines.push(deadline)
        data.assessmentDeadlines.push({
          assessmentId,
          deadlineId: deadline.id,
          role: 'primary',
        })
        return deadline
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
    async listCourseReviews(courseId, userId) {
      requireUserId(userId)
      const data = read()
      const course = requireRecord(data.courses.find((item) => item.id === courseId))
      if (!memberOf(data, course.groupId, userId)) throw new Error('Нет доступа к отзывам курса')
      return data.reviews
        .filter((row) => row.courseId === courseId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
    },
    async upsertCourseReview(authorId, input) {
      requireUserId(authorId)
      return change((data) => upsertDemoCourseReview(data, authorId, input))
    },
    async deleteCourseReview(authorId, reviewId) {
      requireUserId(authorId)
      change((data) => {
        const existing = requireRecord(data.reviews.find((row) => row.id === reviewId))
        if (existing.authorId !== authorId) throw new Error('Можно удалять только свой отзыв')
        data.reviews = data.reviews.filter((row) => row.id !== reviewId)
        return null
      })
    },
  }
}

function upsertDemoCourseReview(
  data: DemoData,
  authorId: string,
  input: UpsertCourseReviewInput,
): CourseReview {
  const course = requireRecord(data.courses.find((item) => item.id === input.courseId))
  if (!memberOf(data, course.groupId, authorId)) throw new Error('Нет доступа к отзывам курса')

  const assessmentId = input.assessmentId === undefined ? null : input.assessmentId
  if (assessmentId !== null) {
    const assessment = requireRecord(data.assessments.find((item) => item.id === assessmentId))
    if (assessment.courseId !== course.id) throw new Error('Элемент контроля не из этого курса')
  }

  const effortMinutes = normalizeOptionalMinutes(input.effortMinutes)
  const difficulty = normalizeOptionalDifficulty(input.difficulty)
  const comment = normalizeOptionalComment(input.comment)
  if (effortMinutes === null && difficulty === null && comment === null) {
    throw new Error('Укажите трудозатраты, сложность или комментарий')
  }

  const existingById = input.id
    ? data.reviews.find((row) => row.id === input.id)
    : undefined
  if (input.id && (!existingById || existingById.authorId !== authorId)) {
    throw new Error('Отзыв недоступен')
  }

  const matchKey = (row: CourseReview) =>
    row.authorId === authorId
    && row.courseId === course.id
    && row.assessmentId === assessmentId

  const previous = existingById ?? data.reviews.find(matchKey)
  if (previous && previous.authorId !== authorId) throw new Error('Отзыв недоступен')

  const entry: CourseReview = {
    id: previous?.id ?? crypto.randomUUID(),
    authorId,
    courseId: course.id,
    assessmentId,
    effortMinutes,
    difficulty,
    comment,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
  }

  const duplicate = data.reviews.find(
    (row) => row.id !== entry.id && matchKey(row),
  )
  if (duplicate) throw new Error('Отзыв по этому предмету уже есть')

  return replace(data.reviews, entry, (row) => row.id === entry.id)
}

function normalizeOptionalMinutes(value: number | null | undefined): number | null {
  if (value === undefined || value === null) return null
  return effortMinutesSchema.parse(value)
}

function normalizeOptionalDifficulty(value: number | null | undefined): number | null {
  if (value === undefined || value === null) return null
  return difficultySchema.parse(value)
}

function normalizeOptionalComment(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null
  const text = value.trim()
  if (!text) return null
  if ([...text].length > 2000) throw new Error('Комментарий слишком длинный')
  return text
}
