import type { AdssRepository } from '@/data/repositories'
import { computeGradeSummary } from '@/domain/grade-engine'
import type { Course, GradeSummary, PassStatus, StudyGroup } from '@/domain/types'

export interface NakopCourseRow {
  course: Course
  summary: GradeSummary
  gradedCount: number
  assessmentCount: number
  targetScore: number | null
}

export interface NakopData {
  group: StudyGroup
  rows: NakopCourseRow[]
}

export async function loadNakopData(
  repo: AdssRepository,
  userId: string,
  groupId: string,
): Promise<NakopData> {
  const [groups, membership, courses] = await Promise.all([
    repo.listMyGroups(userId),
    repo.getMembership(groupId, userId),
    repo.listCourses(groupId),
  ])
  const group = groups.find((item) => item.id === groupId)
  if (!group || !membership) {
    throw new Error('Группа недоступна или вы не состоите в ней')
  }

  const rows = await Promise.all(
    courses.map(async (course) => {
      const [assessments, goal] = await Promise.all([
        repo.listAssessments(course.id),
        repo.getGoal(userId, course.id),
      ])
      const roots = assessments.filter((item) => item.parentId === null)
      const states =
        roots.length > 0
          ? await repo.listAssessmentStates(
              userId,
              roots.map((item) => item.id),
            )
          : []
      const byId = new Map(states.map((state) => [state.assessmentId, state]))
      const summary = computeGradeSummary({
        assessments: roots.map((assessment) => {
          const state = byId.get(assessment.id)
          return {
            id: assessment.id,
            title: assessment.title,
            weightBps: assessment.weightBps,
            isRequired: assessment.isRequired,
            blockingMinScore: assessment.blockingMinScore,
            status: state?.status ?? 'pending',
            actualScore: state?.actualScore ?? null,
            expectedScore: state?.expectedScore ?? null,
          }
        }),
        targetScore: goal?.targetScore ?? null,
        passingScore: course.passingScore,
        gradingSupported: course.gradingSupported,
      })
      const gradedCount = roots.filter((assessment) => {
        const state = byId.get(assessment.id)
        return state?.status === 'graded' || state?.status === 'missed'
      }).length
      return {
        course,
        summary,
        gradedCount,
        assessmentCount: roots.length,
        targetScore: goal?.targetScore ?? null,
      }
    }),
  )

  return { group, rows }
}

export function nakopPassLabel(status: PassStatus): string {
  switch (status) {
    case 'confirmed_failure':
      return 'Прохождение под угрозой'
    case 'at_risk':
      return 'Есть академический риск'
    case 'pass_secured':
      return 'Прохождение обеспечено'
    case 'uncertain':
      return 'Пока неясно'
    case 'unknown':
      return 'Недостаточно данных'
  }
}
