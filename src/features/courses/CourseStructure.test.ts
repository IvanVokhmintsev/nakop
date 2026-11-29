// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BI4_GRADE_COURSE_KEY } from '@/data/bi4-demo-seed'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { CourseStructure } from './CourseStructure'

afterEach(cleanup)

describe('CourseStructure', () => {
  it('does not ask for effort minutes', async () => {
    const repository = createDemoRepository()
    const [group] = await repository.listMyGroups(DEMO_USER_ID)
    const courses = await repository.listCourses(group!.id)
    const course = courses.find((item) => item.courseKey === BI4_GRADE_COURSE_KEY)
    render(createElement(CourseStructure, {
      repository,
      userId: DEMO_USER_ID,
      course: course!,
      canEdit: true,
    }))

    await screen.findByRole('cell', { name: /^Контрольная$/ })
    expect(screen.queryByText(/минут/i)).toBeNull()
    expect(screen.queryByText(/трудозатрат/i)).toBeNull()
  })
})
