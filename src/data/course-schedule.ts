import { indexDeadlines, planningDueDate } from '@/domain/deadlines'
import type { Assessment, AssessmentDeadlineLink, Deadline } from '@/domain/types'
import type { AdssRepository } from './repositories'

export interface CourseSchedule {
  assessments: Assessment[]
  deadlines: Deadline[]
  links: AssessmentDeadlineLink[]
  dueDateByAssessmentId: Map<string, string | null>
}

/** Load assessments with linked deadlines for one course offering. */
export async function loadCourseSchedule(
  repo: AdssRepository,
  courseId: string,
  userId: string,
): Promise<CourseSchedule> {
  const [assessments, deadlines] = await Promise.all([
    repo.listAssessments(courseId),
    repo.listDeadlines(courseId, userId),
  ])
  const links =
    assessments.length === 0
      ? []
      : await repo.listAssessmentDeadlineLinks(assessments.map((item) => item.id), userId)
  const deadlinesById = indexDeadlines(deadlines)
  const dueDateByAssessmentId = new Map(
    assessments.map((assessment) => [
      assessment.id,
      planningDueDate(assessment.id, links, deadlinesById),
    ]),
  )
  return { assessments, deadlines, links, dueDateByAssessmentId }
}
