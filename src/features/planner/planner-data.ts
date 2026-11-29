import { loadCourseSchedule } from '@/data/course-schedule'
import type { AdssRepository } from '@/data/repositories'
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
    const [{ assessments, dueDateByAssessmentId }, goal] = await Promise.all([
      loadCourseSchedule(repo, course.id, userId),
      repo.getGoal(userId, course.id),
    ])
    // MVP: flat control items; nested parentId rows are ignored if present.
    const items = assessments.filter((assessment) => assessment.parentId === null)
    const states = items.length > 0
      ? await repo.listAssessmentStates(userId, items.map(({ id }) => id))
      : []
    const statesByAssessment = new Map(states.map((state) => [state.assessmentId, state]))
    const targetScore = goal?.targetScore ?? null
    const assessmentsWithState = items.map((assessment) => ({
      assessment,
      state: statesByAssessment.get(assessment.id),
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
    const tasks = assessmentsWithState.map<PlannerTask>(({ assessment, state }) => {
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
        dueDate: dueDateByAssessmentId.get(assessment.id) ?? null,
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
