import { loadCourseSchedule } from '@/data/course-schedule'
import type { AdssRepository } from '@/data/repositories'
import type { StudyGroup } from '@/domain/types'
import { selectUpcomingDeadlines, type DashboardDeadline } from './load-dashboard-data'

export interface TodayDeadlinesData {
  groups: StudyGroup[]
  hasCohorts: boolean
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
  const [groups, cohortEvents] = await Promise.all([
    repo.listMyGroups(userId), repo.listCohortDeadlineEvents(userId),
  ])
  const hasCohorts = groups.length > 0 || (await repo.listMyCohorts(userId)).length > 0
  const perGroup = await Promise.all(
    groups.map(async (group) => {
      const courses = await repo.listCourses(group.id)
      const assessmentsByCourse = await Promise.all(
        courses.map(async (course) => {
          const { assessments, deadlines, dueDateByAssessmentId } = await loadCourseSchedule(repo, course.id, userId)
          const linked = assessments
            .filter((assessment) => assessment.parentId === null)
            .flatMap((assessment) => {
              const dueDate = dueDateByAssessmentId.get(assessment.id) ?? null
              if (dueDate === null) return []
              return [{
                assessmentId: assessment.id,
                courseId: course.id,
                courseTitle: course.title,
                title: assessment.title,
                dueDate,
                groupId: group.id,
                groupName: group.name,
              }]
            })
          const personal = deadlines.filter(deadline => deadline.audience === 'user').map(deadline => ({
            assessmentId: deadline.id,
            courseId: course.id,
            courseTitle: course.title,
            title: deadline.title,
            dueDate: deadline.dueDate,
            groupId: group.id,
            groupName: group.name,
          }))
          return [...linked, ...personal]
        }),
      )
      return assessmentsByCourse.flat()
    }),
  )

  return {
    groups,
    hasCohorts,
    deadlines: selectUpcomingDeadlines([
      ...perGroup.flat(),
      ...cohortEvents.map(({ deadlineId, ...event }) => ({ ...event, assessmentId: deadlineId, cohortWide: true })),
    ], today),
    today,
  }
}
