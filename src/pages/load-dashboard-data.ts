import { loadCourseSchedule } from '@/data/course-schedule'
import { canEditGroupStructure, type AdssRepository } from '@/data/repositories'
import { computeGradeSummary } from '@/domain/grade-engine'
import { buildStudyPlan } from '@/domain/priority-engine'
import { horizonDates } from '@/domain/scheduling'
import type {
  Assessment,
  Course,
  GradeSummary,
  GroupMember,
  PassStatus,
  PlannerTask,
  StudyGroup,
  StudyPlan,
  UserAssessmentState,
} from '@/domain/types'
import { selectUpcomingDeadlines as selectTaskDeadlines, type UpcomingDeadline } from './upcoming-deadlines'

export type SetupStepId = 'courses' | 'assessments' | 'grades_or_goals' | 'capacity'

export interface SetupStep {
  id: SetupStepId
  title: string
  done: boolean
  href: string
}

export interface CourseRisk {
  course: Course
  summary: GradeSummary
  passStatus: PassStatus
}

export interface DashboardDeadline {
  /** Stable calendar key. Standalone events use the deadline ID. */
  assessmentId: string
  courseId: string
  courseTitle: string
  title: string
  dueDate: string
  groupId: string
  groupName: string
  canOpenCourse?: boolean
  sourceNote?: string | null
  sourceUrl?: string | null
  cohortWide?: boolean
}

export interface DashboardData {
  group: StudyGroup
  membership: GroupMember
  courses: Course[]
  risks: CourseRisk[]
  upcomingDeadlines: UpcomingDeadline[]
  plan: StudyPlan | null
  deadlines: {
    nearest: DashboardDeadline | null
    following: DashboardDeadline[]
  }
  setupSteps: SetupStep[]
  incompleteDataWarnings: string[]
  today: string
  todayCapacityMinutes: number | null
}

export function selectUpcomingDeadlines(
  items: DashboardDeadline[],
  today: string,
): DashboardData['deadlines'] {
  const upcoming = items
    .filter((item) => item.dueDate >= today)
    .sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate)
      || a.title.localeCompare(b.title, 'ru')
      || a.assessmentId.localeCompare(b.assessmentId))
  return {
    nearest: upcoming[0] ?? null,
    following: upcoming.slice(1),
  }
}

function effort(
  assessment: Assessment,
  state: UserAssessmentState | undefined,
): Pick<PlannerTask, 'remainingMinutes' | 'effortSource'> {
  if (state?.remainingMinutes != null) {
    return { remainingMinutes: state.remainingMinutes, effortSource: 'personal_remaining' }
  }
  if (state?.effortMinutesOverride != null) {
    return { remainingMinutes: state.effortMinutesOverride, effortSource: 'personal_override' }
  }
  if (assessment.defaultEffortMinutes !== null) {
    return { remainingMinutes: assessment.defaultEffortMinutes, effortSource: 'editor' }
  }
  return { remainingMinutes: null, effortSource: 'unknown' }
}

/** MVP uses flat control items only; nested rows (if any) are ignored. */
function flatAssessments(assessments: Assessment[]): Assessment[] {
  return assessments.filter((item) => item.parentId === null)
}

async function loadCourseBundle(repo: AdssRepository, userId: string, course: Course) {
  const [{ assessments, dueDateByAssessmentId }, goal] = await Promise.all([
    loadCourseSchedule(repo, course.id, userId),
    repo.getGoal(userId, course.id),
  ])
  const items = flatAssessments(assessments)
  const states =
    items.length > 0
      ? await repo.listAssessmentStates(
          userId,
          items.map((item) => item.id),
        )
      : []
  const statesByAssessment = new Map(states.map((state) => [state.assessmentId, state]))
  const targetScore = goal?.targetScore ?? null
  const assessmentsWithState = items.map((assessment) => ({
    assessment,
    state: statesByAssessment.get(assessment.id),
    dueDate: dueDateByAssessmentId.get(assessment.id) ?? null,
  }))
  const summary = computeGradeSummary({
    assessments: assessmentsWithState.map(({ assessment, state }) => ({
      id: assessment.id,
      title: assessment.title,
      weightBps: assessment.weightBps,
      isRequired: assessment.isRequired,
      blockingMinScore: assessment.blockingMinScore,
      status: state?.status ?? 'pending',
      actualScore: state?.actualScore ?? null,
      expectedScore: state?.expectedScore ?? null,
    })),
    targetScore,
    passingScore: course.passingScore,
    gradingSupported: course.gradingSupported,
  })
  const tasks = assessmentsWithState.map<PlannerTask>(({ assessment, state, dueDate }) => {
    const expectedScore = state?.expectedScore ?? null
    const weight = assessment.weightBps / 10000
    return {
      ...effort(assessment, state),
      id: assessment.id,
      title: assessment.title,
      weightBps: assessment.weightBps,
      isRequired: assessment.isRequired,
      blockingMinScore: assessment.blockingMinScore,
      status: state?.status ?? 'pending',
      expectedScore,
      courseId: course.id,
      courseTitle: course.title,
      dueDate,
      gradingSupported: summary.valid,
      passingScore: course.passingScore,
      targetScore,
      maxPossible: summary.maxPossible,
      maxGain: summary.valid ? weight * 10 : 0,
      potentialGain: summary.valid && expectedScore !== null ? weight * expectedScore : null,
    }
  })
  return {
    course,
    assessments: assessmentsWithState.map(({ assessment, dueDate }) => ({ assessment, dueDate })),
    summary,
    tasks,
    hasPersonalData: states.length > 0 || goal !== null,
  }
}

export async function loadDashboardData(
  repo: AdssRepository,
  userId: string,
  groupId: string,
  today: string,
): Promise<DashboardData> {
  const dates = horizonDates(today)
  const [groups, membership, courses, capacity] = await Promise.all([
    repo.listMyGroups(userId),
    repo.getMembership(groupId, userId),
    repo.listCourses(groupId),
    repo.listCapacity(userId, today, dates[dates.length - 1]!),
  ])

  const group = groups.find((item) => item.id === groupId)
  if (!group || !membership) {
    throw new Error('Группа недоступна или вы не состоите в ней')
  }

  const bundles = await Promise.all(courses.map((course) => loadCourseBundle(repo, userId, course)))
  const assessmentCount = bundles.reduce((sum, bundle) => sum + bundle.assessments.length, 0)
  const hasPersonalData = bundles.some((bundle) => bundle.hasPersonalData)
  const capacityByDate = Object.fromEntries(
    capacity.map(({ date, availableMinutes }) => [date, availableMinutes]),
  )
  const todayCapacityMinutes = capacityByDate[today] ?? null
  const hasAnyCapacity = capacity.length > 0

  const risks: CourseRisk[] = courses.map((course, index) => ({
    course,
    summary: bundles[index]!.summary,
    passStatus: bundles[index]!.summary.passStatus,
  }))

  const setupSteps: SetupStep[] = [
    {
      id: 'courses',
      title: 'Добавьте курсы в группу',
      done: courses.length > 0,
      href: `/g/${groupId}/courses`,
    },
    {
      id: 'assessments',
      title: 'Заполните элементы контроля и веса',
      done: assessmentCount > 0,
      href: `/g/${groupId}/courses`,
    },
    {
      id: 'grades_or_goals',
      title: 'Введите личные оценки или цель по курсу',
      done: hasPersonalData,
      href:
        courses[0] !== undefined
          ? `/g/${groupId}/courses/${courses[0].id}`
          : `/g/${groupId}/courses`,
    },
    {
      id: 'capacity',
      title: 'Укажите доступное время на сегодня',
      done: todayCapacityMinutes !== null,
      href: `/g/${groupId}/planner`,
    },
  ]

  const incompleteDataWarnings: string[] = []
  if (courses.some((course) => !course.gradingSupported)) {
    incompleteDataWarnings.push(
      'Есть курсы с неподдерживаемой формулой — по ним нет числового академического риска.',
    )
  }
  if (bundles.some((bundle) => bundle.assessments.some((item) => item.dueDate === null))) {
    incompleteDataWarnings.push(
      'У части элементов контроля нет связанного дедлайна — они не попадут в недельный план.',
    )
  }
  if (!hasAnyCapacity) {
    incompleteDataWarnings.push(
      'Доступное время ещё не задано: неизвестная доступность не считается нулём.',
    )
  }

  const deadlines = selectUpcomingDeadlines(
    bundles.flatMap((bundle) =>
      bundle.assessments.flatMap(({ assessment, dueDate }) =>
        dueDate === null
          ? []
          : [{
              assessmentId: assessment.id,
              courseId: bundle.course.id,
              courseTitle: bundle.course.title,
              title: assessment.title,
              dueDate,
              groupId: group.id,
              groupName: group.name,
            }],
      ),
    ),
    today,
  )
  const tasks = bundles.flatMap((bundle) => bundle.tasks)
  const upcomingDeadlines = selectTaskDeadlines(tasks, today)
  const plan =
    courses.length === 0 || assessmentCount === 0
      ? null
      : buildStudyPlan({
          tasks,
          today,
          capacityByDate,
        })

  return {
    group,
    membership,
    courses,
    risks,
    upcomingDeadlines,
    plan,
    deadlines,
    setupSteps,
    incompleteDataWarnings,
    today,
    todayCapacityMinutes,
  }
}

export function dashboardNextStep(data: DashboardData) {
  const base = `/g/${data.group.id}`
  const [course] = data.courses
  if (!data.plan && canEditGroupStructure(data.membership.role)) {
    if (!course) return { label: 'Добавить первый курс', href: `${base}/courses?add=course` }
    return { label: `Добавить работу в «${course.title}»`, href: `${base}/courses/${course.id}?view=structure&add=work` }
  }
  if (data.todayCapacityMinutes === null) return { label: 'Указать время на сегодня', href: null }

  const recommended = data.plan?.todayRecommendation?.task
  const missingEffort = data.plan?.needsClarification.find(({ task }) => task.remainingMinutes === null && task.dueDate !== null)?.task
  const task = recommended ?? missingEffort
  if (task) {
    const label = recommended ? `Открыть работу «${task.title}»` : `Указать трудозатраты на «${task.title}»`
    return { label, href: `${base}/courses/${task.courseId}?work=${encodeURIComponent(task.id)}` }
  }
  return { label: 'Открыть недельный план', href: `${base}/planner` }
}

export function passStatusLabel(status: PassStatus): string {
  switch (status) {
    case 'confirmed_failure':
      return 'Прохождение под угрозой'
    case 'at_risk':
      return 'Есть академический риск'
    case 'pass_secured':
      return 'Прохождение обеспечено'
    case 'uncertain':
      return 'Прохождение пока неясно'
    case 'unknown':
      return 'Недостаточно данных'
  }
}
