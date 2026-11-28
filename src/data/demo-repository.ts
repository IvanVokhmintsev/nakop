import type { Assessment, Course, GroupMember, Profile, StudyCapacity, StudyGroup, UserAssessmentState, UserCourseGoal } from '@/domain/types'
import { assessmentStatusSchema, availableMinutesSchema, httpUrlSchema, scoreSchema, weightBpsSchema } from '@/domain/validation'
import type { AdssRepository } from './repositories'
import { validateMinutes } from './repository-validation'

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001'
const groupId = '00000000-0000-4000-8000-000000000002'
const courseId = '00000000-0000-4000-8000-000000000003'
const storageKey = 'adss-demo-v1'

interface DemoData {
  profile: Profile
  groups: StudyGroup[]
  members: GroupMember[]
  invites: Record<string, { hash: string; expiresAt: number }>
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
    profile: { id: DEMO_USER_ID, displayName: 'Демо-студент', createdAt },
    groups: [{ id: groupId, name: 'Демо ВШБ', academicYear: '2026-2027', ownerId: DEMO_USER_ID, createdAt }],
    members: [{ groupId, userId: DEMO_USER_ID, role: 'owner', joinedAt: createdAt }],
    invites: {},
    courses: [{
      id: courseId, groupId, title: 'Демо: анализ данных', courseKey: 'demo-data-analysis',
      term: '2026-2027', teacherName: null, passingScore: 4, gradingSupported: true,
      gradingNote: null, ...source, ...audit,
    }],
    assessments: [
      { title: 'Контрольная', weightBps: 3000, defaultEffortMinutes: 60, blockingMinScore: null },
      { title: 'Проект', weightBps: 3000, defaultEffortMinutes: 180, blockingMinScore: null },
      { title: 'Экзамен', weightBps: 4000, defaultEffortMinutes: 120, blockingMinScore: 4 },
    ].map((assessment, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index + 4}`, courseId, dueDate: null,
      isRequired: true, ...assessment, ...source, ...audit,
    })),
    goals: [],
    states: [],
    capacity: [],
  }
}

function requireDemoUser(id: string) {
  if (id !== DEMO_USER_ID) throw new Error('В деморежиме доступен один локальный пользователь')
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


function audit() {
  return { updatedBy: DEMO_USER_ID, updatedAt: new Date().toISOString() }
}

function validateCourse(course: Course) {
  requiredText(course.title)
  requiredText(course.term)
  scoreSchema.parse(course.passingScore)
  if (course.sourceUrl !== null) httpUrlSchema.parse(course.sourceUrl)
  return course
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

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function hashInvite(token: string) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))))
}

async function newInvite() {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  return { token, entry: { hash: await hashInvite(token), expiresAt: Date.now() + 7 * 86400000 } }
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
      requireDemoUser(userId)
      return read().profile
    },
    async upsertProfile(profile) {
      requireDemoUser(profile.id)
      return change((data) => {
        data.profile.displayName = requiredText(profile.displayName, 120)
        return data.profile
      })
    },
    async listMyGroups(userId) {
      requireDemoUser(userId)
      return read().groups
    },
    async createGroup(userId, input) {
      requireDemoUser(userId)
      const name = requiredText(input.name, 120)
      const academicYear = requiredText(input.academicYear, 40)
      const invite = await newInvite()
      const group = { id: crypto.randomUUID(), name, academicYear, ownerId: userId, createdAt: new Date().toISOString() }
      return change((data) => {
        data.groups.push(group)
        data.members.push({ groupId: group.id, userId, role: 'owner', joinedAt: group.createdAt })
        data.invites[group.id] = invite.entry
        return { group, inviteToken: invite.token }
      })
    },
    async joinGroup(userId, inviteToken) {
      requireDemoUser(userId)
      const hash = await hashInvite(inviteToken.trim())
      const data = read()
      const group = data.groups.find(({ id }) => {
        const invite = data.invites[id]
        return invite?.hash === hash && invite.expiresAt > Date.now()
      })
      if (!group) throw new Error('Приглашение недействительно или истекло')
      const membership = requireRecord(data.members.find((member) => member.groupId === group.id))
      return { group, membership }
    },
    async rotateInvite(ownerId, groupId) {
      requireDemoUser(ownerId)
      const invite = await newInvite()
      return change((data) => {
        requireRecord(data.groups.find((group) => group.id === groupId))
        data.invites[groupId] = invite.entry
        return { inviteToken: invite.token }
      })
    },
    async getMembership(groupId, userId) {
      return read().members.find((member) => member.groupId === groupId && member.userId === userId) ?? null
    },
    async listMembers(groupId) {
      return read().members.filter((member) => member.groupId === groupId)
    },
    async listCourses(groupId) {
      return read().courses.filter((course) => course.groupId === groupId)
        .sort((a, b) => a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id))
    },
    async createCourse(editorId, input) {
      requireDemoUser(editorId)
      const course = validateCourse({
        id: crypto.randomUUID(), groupId: input.groupId, title: input.title, term: input.term,
        passingScore: input.passingScore, gradingSupported: input.gradingSupported,
        courseKey: input.courseKey ?? null, teacherName: input.teacherName ?? null,
        gradingNote: input.gradingNote ?? null, sourceNote: input.sourceNote ?? null,
        sourceUrl: input.sourceUrl ?? null, ...audit(),
      })
      return change((data) => {
        requireRecord(data.groups.find((group) => group.id === course.groupId))
        data.courses.push(course)
        return course
      })
    },
    async updateCourse(editorId, courseId, { groupId, ...patch }) {
      requireDemoUser(editorId)
      return change((data) => {
        const current = requireRecord(data.courses.find((course) => course.id === courseId))
        if (groupId !== undefined && groupId !== current.groupId) throw new Error('Нельзя перенести курс в другую группу')
        if (Object.values(patch).every((value) => value === undefined)) throw new Error('Не указаны поля курса')
        const course = validateCourse({ ...mergeDefined(current, patch), ...audit() })
        return replace(data.courses, course, (row) => row.id === courseId)
      })
    },
    async listAssessments(courseId) {
      return read().assessments.filter((assessment) => assessment.courseId === courseId)
        .sort((a, b) => (a.dueDate ?? '99999').localeCompare(b.dueDate ?? '99999') || a.id.localeCompare(b.id))
    },
    async createAssessment(editorId, input) {
      requireDemoUser(editorId)
      const assessment = validateAssessment({
        id: crypto.randomUUID(), courseId: input.courseId, title: input.title,
        weightBps: input.weightBps, isRequired: input.isRequired, dueDate: input.dueDate ?? null,
        blockingMinScore: input.blockingMinScore ?? null, defaultEffortMinutes: input.defaultEffortMinutes ?? null,
        sourceNote: input.sourceNote ?? null, sourceUrl: input.sourceUrl ?? null, ...audit(),
      })
      return change((data) => {
        requireRecord(data.courses.find((course) => course.id === assessment.courseId))
        data.assessments.push(assessment)
        return assessment
      })
    },
    async updateAssessment(editorId, assessmentId, { courseId, ...patch }) {
      requireDemoUser(editorId)
      return change((data) => {
        const current = requireRecord(data.assessments.find((assessment) => assessment.id === assessmentId))
        if (courseId !== undefined && courseId !== current.courseId) throw new Error('Нельзя перенести задание в другой курс')
        if (Object.values(patch).every((value) => value === undefined)) throw new Error('Не указаны поля задания')
        const assessment = validateAssessment({ ...mergeDefined(current, patch), ...audit() })
        return replace(data.assessments, assessment, (row) => row.id === assessmentId)
      })
    },
    async getGoal(userId, courseId) {
      requireDemoUser(userId)
      return read().goals.find((goal) => goal.courseId === courseId) ?? null
    },
    async upsertGoal(userId, courseId, targetScore) {
      requireDemoUser(userId)
      scoreSchema.parse(targetScore)
      return change((data) => {
        requireRecord(data.courses.find((course) => course.id === courseId))
        return replace(data.goals, { userId, courseId, targetScore }, (goal) => goal.courseId === courseId)
      })
    },
    async listAssessmentStates(userId, assessmentIds) {
      requireDemoUser(userId)
      const ids = new Set(assessmentIds)
      return read().states.filter((state) => ids.has(state.assessmentId))
    },
    async upsertAssessmentState(userId, state) {
      requireDemoUser(userId)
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
        return replace(data.states, entry, (row) => row.assessmentId === state.assessmentId)
      })
    },
    async listCapacity(userId, fromDate, toDate) {
      requireDemoUser(userId)
      validDate(fromDate)
      validDate(toDate)
      return read().capacity.filter((entry) => entry.date >= fromDate && entry.date <= toDate)
        .sort((a, b) => a.date.localeCompare(b.date))
    },
    async upsertCapacity(userId, date, availableMinutes) {
      requireDemoUser(userId)
      validDate(date)
      availableMinutesSchema.parse(availableMinutes)
      return change((data) => replace(data.capacity, { userId, date, availableMinutes }, (entry) => entry.date === date))
    },
  }
}
