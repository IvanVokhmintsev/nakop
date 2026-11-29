import { loadCourseSchedule } from '@/data/course-schedule'
import { canEditGroupStructure, type AdssRepository } from '@/data/repositories'
import type { StudyGroup } from '@/domain/types'
import { selectUpcomingDeadlines, type DashboardDeadline } from './load-dashboard-data'

export interface TodayCourseOption {
  id: string
  title: string
  groupId: string
  groupName: string
  canEdit: boolean
}

export interface TodayDeadlinesData {
  groups: StudyGroup[]
  courses: TodayCourseOption[]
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
      const [courses, membership] = await Promise.all([
        repo.listCourses(group.id),
        repo.getMembership(group.id, userId),
      ])
      const canEdit = canEditGroupStructure(membership?.role)
      const courseOptions: TodayCourseOption[] = courses.map((course) => ({
        id: course.id,
        title: course.title,
        groupId: group.id,
        groupName: group.name,
        canEdit,
      }))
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
      return { courseOptions, deadlineRows: assessmentsByCourse.flat() }
    }),
  )

  return {
    groups,
    courses: perGroup.flatMap((item) => item.courseOptions),
    hasCohorts,
    deadlines: selectUpcomingDeadlines([
      ...perGroup.flatMap((item) => item.deadlineRows),
      ...cohortEvents.map(({ deadlineId, ...event }) => ({ ...event, assessmentId: deadlineId, cohortWide: true })),
    ], today),
    today,
  }
}
