import { useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { canEditGroupStructure } from '@/data/repositories'
import type { Course, GroupMember } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { CourseStructure } from '@/features/courses'
import { CourseGrades } from '@/features/grades'
import { CourseReviews } from '@/features/reviews'
import { isSupabaseConfigured } from '@/lib/supabase'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'

export function CourseDetailPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '', courseId = '' } = useParams()
  return (
    <CourseDetailView
      key={JSON.stringify([groupId, courseId, identity.userId])}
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
  const [params] = useSearchParams()
  const structure = params.get('view') === 'structure'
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
    <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <Link className="text-sm text-indigo-800 underline" to={`/g/${groupId}/courses`}>Все курсы</Link>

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

          {structure ? (
            <section className="space-y-4">
              <Link className="text-indigo-800 underline" to={`/g/${groupId}/courses/${courseId}`}>К моим работам</Link>
              <CourseStructure repository={repository} userId={identity.userId} course={course}
                canEdit={canEdit} addingWork={params.get('add') === 'work'} onCourseUpdated={setCourse} />
            </section>
          ) : (
            <>
              <CourseGrades selectedWorkId={params.get('work')} repository={repository} userId={identity.userId} course={course} />
              <CourseReviews
                repository={repository}
                userId={identity.userId}
                course={course}
                demoMode={!isSupabaseConfigured()}
              />
              <nav aria-label="Действия по курсу" className="flex flex-wrap gap-5 border-t border-slate-200 pt-4">
                <Link className="font-medium text-indigo-800 underline" to={`/g/${groupId}/planner`}>Открыть план</Link>
                <Link className="text-slate-700 underline" to="?view=structure">
                  {canEdit ? 'Задания и дедлайны курса' : 'Дедлайны и правила оценивания'}
                </Link>
              </nav>
            </>
          )}
        </div>
      ) : null}
    </main>
  )
}
