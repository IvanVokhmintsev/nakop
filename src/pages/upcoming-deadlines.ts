import type { AssessmentStatus, PlannerTask } from '@/domain/types'

const OPEN_STATUSES = new Set<AssessmentStatus>(['pending', 'in_progress', 'submitted'])

export interface UpcomingDeadline {
  assessmentId: string
  title: string
  courseId: string
  courseTitle: string
  dueDate: string
  status: AssessmentStatus
  isRequired: boolean
  isOverdue: boolean
}

type DeadlineSource = Pick<
  PlannerTask,
  'id' | 'title' | 'courseId' | 'courseTitle' | 'dueDate' | 'status' | 'isRequired'
>

/** Open assessments with a due date, nearest first. Missing due dates stay out. */
export function selectUpcomingDeadlines(
  tasks: DeadlineSource[],
  today: string,
  limit = 8,
): UpcomingDeadline[] {
  return tasks
    .filter(
      (task): task is DeadlineSource & { dueDate: string } =>
        task.dueDate !== null && OPEN_STATUSES.has(task.status),
    )
    .map((task) => ({
      assessmentId: task.id,
      title: task.title,
      courseId: task.courseId,
      courseTitle: task.courseTitle,
      dueDate: task.dueDate,
      status: task.status,
      isRequired: task.isRequired,
      isOverdue: task.dueDate < today,
    }))
    .sort(
      (left, right) =>
        left.dueDate.localeCompare(right.dueDate) ||
        left.title.localeCompare(right.title, 'ru') ||
        left.assessmentId.localeCompare(right.assessmentId),
    )
    .slice(0, Math.max(0, limit))
}
