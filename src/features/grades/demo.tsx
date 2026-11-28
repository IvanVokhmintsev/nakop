import { createRoot } from 'react-dom/client'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { CourseGrades } from './CourseGrades'
import '@/index.css'

const root = createRoot(document.getElementById('grades')!)
async function showDemo() {
  const repository = createDemoRepository()
  const groups = await repository.listMyGroups(DEMO_USER_ID)
  for (const group of groups) {
    const courses = await repository.listCourses(group.id)
    const course = courses.find(candidate => candidate.courseKey === 'demo-data-analysis')
    if (course) {
      root.render(<CourseGrades repository={repository} userId={DEMO_USER_ID} course={course} />)
      return
    }
  }
  root.render(<p>Демонстрационный курс отсутствует.</p>)
}
void showDemo().catch(() => root.render(<p role="alert">Не удалось открыть демонстрационный курс.</p>))
