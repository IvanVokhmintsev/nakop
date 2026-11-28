import type { AdssRepository } from '@/data/repositories'
import { listDeadlineLeaves, resolveCourseLevelInputs } from '@/domain/assessment-tree'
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
import { selectUpcomingDeadlines, type UpcomingDeadline } from './upcoming-deadlines'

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

export interface DashboardData {
  group: StudyGroup
  membership: GroupMember
  courses: Course[]
  risks: CourseRisk[]
  upcomingDeadlines: UpcomingDeadline[]
  plan: StudyPlan | null
  setupSteps: SetupStep[]
  incompleteDataWarnings: string[]
  today: string
  todayCapacityMinutes: number | null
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

async function loadCourseBundle(repo: AdssRepository, userId: string, course: Course) {
  const [assessments, goal] = await Promise.all([
    repo.listAssessments(course.id),
    repo.getGoal(userId, course.id),
  ])
  const states =
    assessments.length > 0
      ? await repo.listAssessmentStates(
          userId,
          assessments.map((item) => item.id),
        )
      : []
  const statesByAssessment = new Map(states.map((state) => [state.assessmentId, state]))
  const targetScore = goal?.targetScore ?? null
  const { inputs, warnings: treeWarnings } = resolveCourseLevelInputs(assessments, statesByAssessment)
  const summary = computeGradeSummary({
    assessments: inputs,
    targetScore,
    passingScore: course.passingScore,
    gradingSupported: course.gradingSupported,
  })
  const leaves = listDeadlineLeaves(assessments)
  const byId = new Map(assessments.map((item) => [item.id, item]))
  const tasks = leaves.map<PlannerTask>((leaf) => {
    const assessment = byId.get(leaf.id)!
    const state = statesByAssessment.get(leaf.id)
    const expectedScore = state?.expectedScore ?? null
    const weight = leaf.weightBps / 10000
    return {
      ...effort(assessment, state),
      id: leaf.id,
      title: leaf.title,
      weightBps: leaf.weightBps,
      isRequired: leaf.isRequired,
      blockingMinScore: leaf.blockingMinScore,
      status: state?.status ?? 'pending',
      expectedScore,
      courseId: course.id,
      courseTitle: course.title,
      dueDate: leaf.dueDate,
      gradingSupported: summary.valid,
      passingScore: course.passingScore,
      targetScore,
      maxPossible: summary.maxPossible,
      maxGain: summary.valid ? weight * 10 : 0,
      potentialGain: summary.valid && expectedScore !== null ? weight * expectedScore : null,
    }
  })
  return {
    assessments,
    summary,
    tasks,
    treeWarnings,
    leaves,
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
  for (const warning of bundles.flatMap((bundle) => bundle.treeWarnings)) {
    incompleteDataWarnings.push(warning)
  }
  if (bundles.some((bundle) => bundle.leaves.some((item) => item.dueDate === null))) {
    incompleteDataWarnings.push(
      'У части элементов контроля (или подзадач) нет дедлайна — они не попадут в недельный план.',
    )
  }
  if (!hasAnyCapacity) {
    incompleteDataWarnings.push(
      'Доступное время ещё не задано: неизвестная доступность не считается нулём.',
    )
  }

  const tasks = bundles.flatMap((bundle) => bundle.tasks)
  const upcomingDeadlines = selectUpcomingDeadlines(tasks, today)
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
    setupSteps,
    incompleteDataWarnings,
    today,
    todayCapacityMinutes,
  }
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
