import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import type { Course } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { CourseGrades } from '@/features/grades'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'

export function NakopCoursePage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '', courseId = '' } = useParams()
  return (
    <NakopCourseView
      key={`${groupId}:${courseId}:${identity.userId}`}
      identity={identity}
      groupId={groupId}
      courseId={courseId}
    />
  )
}

function NakopCourseView({
  identity,
  groupId,
  courseId,
}: {
  identity: AuthIdentity
  groupId: string
  courseId: string
}) {
  const repository = useMemo(() => createRepository(), [])
  const [course, setCourse] = useState<Course | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    async function load() {
      try {
        const [member, courses] = await Promise.all([
          repository.getMembership(groupId, identity.userId),
          repository.listCourses(groupId),
        ])
        if (!active) return
        if (!member) {
          setCourse(null)
          setError('Группа недоступна или вы не состоите в ней')
          return
        }
        const found = courses.find((item) => item.id === courseId) ?? null
        setCourse(found)
        if (!found) setError('Курс не найден в этой группе')
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Не удалось загрузить курс')
        setCourse(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [repository, identity.userId, groupId, courseId])

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <div className="flex flex-wrap gap-4 text-sm">
        <Link className="text-slate-700 underline-offset-2 hover:underline" to={`/g/${groupId}/nakop`}>
          ← Все предметы
        </Link>
        <Link
          className="text-slate-700 underline-offset-2 hover:underline"
          to={`/g/${groupId}/courses/${courseId}`}
        >
          Карточка курса
        </Link>
      </div>

      {loading ? <LoadingBlock className="mt-4">Загрузка…</LoadingBlock> : null}
      {error ? <ErrorBlock className="mt-4">{error}</ErrorBlock> : null}

      {course ? (
        <div className="mt-4 space-y-6">
          <header>
            <p className="text-sm text-slate-500">Накоп по предмету</p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{course.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{course.term}</p>
          </header>
          <CourseGrades
            repository={repository}
            userId={identity.userId}
            course={course}
            stickySummary
          />
        </div>
      ) : null}
    </main>
  )
}
