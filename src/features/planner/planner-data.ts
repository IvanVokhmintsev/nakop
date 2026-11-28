import type { AdssRepository } from '@/data/repositories'
import { listDeadlineLeaves, resolveCourseLevelInputs } from '@/domain/assessment-tree'
import { computeGradeSummary } from '@/domain/grade-engine'
import { horizonDates } from '@/domain/scheduling'
import type { Assessment, PassStatus, PlannerTask, UserAssessmentState } from '@/domain/types'

function effort(assessment: Assessment, state: UserAssessmentState | undefined):
  Pick<PlannerTask, 'remainingMinutes' | 'effortSource'> {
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

export async function loadPlannerData(repo: AdssRepository, userId: string, groupId: string, today: string) {
  const dates = horizonDates(today)
  const [courses, capacity] = await Promise.all([
    repo.listCourses(groupId),
    repo.listCapacity(userId, today, dates[dates.length - 1]!),
  ])

  const courseData = await Promise.all(courses.map(async (course) => {
    const [assessments, goal] = await Promise.all([
      repo.listAssessments(course.id),
      repo.getGoal(userId, course.id),
    ])
    const states = assessments.length > 0
      ? await repo.listAssessmentStates(userId, assessments.map(({ id }) => id))
      : []
    const statesByAssessment = new Map(states.map((state) => [state.assessmentId, state]))
    const targetScore = goal?.targetScore ?? null
    const { inputs } = resolveCourseLevelInputs(assessments, statesByAssessment)
    const summary = computeGradeSummary({
      assessments: inputs,
      targetScore,
      passingScore: course.passingScore,
      gradingSupported: course.gradingSupported,
    })
    const byId = new Map(assessments.map((item) => [item.id, item]))
    const tasks = listDeadlineLeaves(assessments).map<PlannerTask>((leaf) => {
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
    return { courseId: course.id, passStatus: summary.passStatus, tasks }
  }))

  return {
    tasks: courseData.flatMap(({ tasks }) => tasks),
    passStatusByCourse: Object.fromEntries<PassStatus>(courseData.map(({ courseId, passStatus }) =>
      [courseId, passStatus],
    )),
    capacityByDate: Object.fromEntries<number | undefined>(capacity.map(({ date, availableMinutes }) =>
      [date, availableMinutes],
    )),
  }
}
