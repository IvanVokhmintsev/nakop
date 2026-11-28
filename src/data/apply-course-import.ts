import type { Assessment, Course } from '@/domain/types'
import type { AdssRepository } from './repositories'
import type { HseCourseImportDraft } from '@/domain/hse-course-import'

export interface AppliedCourseImport {
  course: Course
  assessments: Assessment[]
}

/** Create a course and its assessments from a validated HSE import draft. */
export async function applyCourseImport(
  repository: AdssRepository,
  editorId: string,
  groupId: string,
  draft: HseCourseImportDraft,
): Promise<AppliedCourseImport> {
  if (!draft.importable) {
    throw new Error('Импорт не готов: проверьте предупреждения парсера')
  }
  if (!draft.course.title.trim() || !draft.course.term.trim()) {
    throw new Error('У курса должны быть название и учебный период')
  }

  const course = await repository.createCourse(editorId, {
    groupId,
    ...draft.course,
  })

  const assessments: Assessment[] = []
  for (const { dueDate, ...assessment } of draft.assessments) {
    const created = await repository.createAssessment(editorId, {
      courseId: course.id,
      ...assessment,
    })
    if (dueDate) {
      await repository.syncAssessmentPrimaryDueDate(editorId, created.id, dueDate)
    }
    assessments.push(created)
  }

  return { course, assessments }
}
