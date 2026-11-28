import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { canEditGroupStructure } from '@/data/repositories'
import type { Course, GroupMember } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { CourseStructure } from '@/features/courses'
import { CourseGrades } from '@/features/grades'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'

export function CourseDetailPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '', courseId = '' } = useParams()
  return (
    <CourseDetailView
      key={`${groupId}:${courseId}`}
      identity={identity}
      groupId={groupId}
      courseId={courseId}
    />
  )
}

function CourseDetailView({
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
  const [membership, setMembership] = useState<GroupMember | null>(null)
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
          setMembership(null)
          setCourse(null)
          setError('Группа недоступна или вы не состоите в ней')
          return
        }
        const found = courses.find((item) => item.id === courseId) ?? null
        setMembership(member)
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

  const canEdit = canEditGroupStructure(membership?.role)

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div className="flex flex-wrap gap-3 text-sm">
        <Link className="text-slate-600 underline-offset-2 hover:underline" to={`/g/${groupId}`}>
          ← Сегодня
        </Link>
        <Link
          className="text-slate-600 underline-offset-2 hover:underline"
          to={`/g/${groupId}/courses`}
        >
          Все курсы
        </Link>
      </div>

      {loading ? <LoadingBlock className="mt-4">Загрузка курса…</LoadingBlock> : null}
      {error ? (
        <ErrorBlock className="mt-4">{error}</ErrorBlock>
      ) : null}

      {course ? (
        <div className="mt-4 space-y-8">
          <header>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{course.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{course.term}</p>
          </header>

          <section aria-labelledby="structure-heading" className="space-y-3">
            <h2 id="structure-heading" className="text-lg font-semibold">
              Структура курса
            </h2>
            <p className="text-sm text-slate-600">Общие данные группы (вес, дедлайны, источники).</p>
            <CourseStructure
              repository={repository}
              userId={identity.userId}
              course={course}
              canEdit={canEdit}
              onCourseUpdated={setCourse}
            />
          </section>

          <section aria-labelledby="grades-heading" className="space-y-3 border-t border-slate-200 pt-6">
            <h2 id="grades-heading" className="text-lg font-semibold">
              Мои оценки и цель
            </h2>
            <p className="text-sm text-slate-600">
              Личные данные видны только вам. Отсутствующая оценка не считается нулём.
            </p>
            <CourseGrades repository={repository} userId={identity.userId} course={course} />
          </section>
        </div>
      ) : null}
    </main>
  )
}
