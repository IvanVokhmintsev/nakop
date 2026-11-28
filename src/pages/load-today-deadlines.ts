import type { AdssRepository } from '@/data/repositories'
import type { StudyGroup } from '@/domain/types'
import { selectUpcomingDeadlines, type DashboardDeadline } from './load-dashboard-data'

export interface TodayDeadlinesData {
  groups: StudyGroup[]
  deadlines: {
    nearest: DashboardDeadline | null
    following: DashboardDeadline[]
  }
  today: string
}

export async function loadTodayDeadlines(
  repo: AdssRepository,
  userId: string,
  today: string,
): Promise<TodayDeadlinesData> {
  const groups = await repo.listMyGroups(userId)
  const perGroup = await Promise.all(
    groups.map(async (group) => {
      const courses = await repo.listCourses(group.id)
      const assessmentsByCourse = await Promise.all(
        courses.map(async (course) => {
          const assessments = await repo.listAssessments(course.id)
          return assessments
            .filter((assessment) => assessment.parentId === null && assessment.dueDate !== null)
            .map((assessment) => ({
              assessmentId: assessment.id,
              courseId: course.id,
              courseTitle: course.title,
              title: assessment.title,
              dueDate: assessment.dueDate as string,
              groupId: group.id,
              groupName: group.name,
            }))
        }),
      )
      return assessmentsByCourse.flat()
    }),
  )

  return {
    groups,
    deadlines: selectUpcomingDeadlines(perGroup.flat(), today),
    today,
  }
}
