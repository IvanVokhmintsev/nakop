import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { canEditGroupStructure, formatGroupCohortLabel } from '@/data/repositories'
import { currentAcademicYear } from '@/domain/academic-year'
import { admissionYearOptions } from '@/domain/admission-year'
import type { Course, GroupMember, Specialty, StudyGroup } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { formatModulesLabel } from '@/domain/hse-modules'
import { CourseStructure, HseCourseImport } from '@/features/courses'

const fieldClass = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonClass = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50'
const secondaryButtonClass =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 disabled:opacity-50'
const NEW_SPECIALTY = '__new__'

export function GroupWorkspace({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  return <GroupWorkspaceView key={groupId} identity={identity} groupId={groupId} />
}

function GroupWorkspaceView({ identity, groupId }: { identity: AuthIdentity; groupId: string }) {
  const repository = useMemo(() => createRepository(), [])
  const yearOptions = useMemo(() => admissionYearOptions(), [])
  const [group, setGroup] = useState<StudyGroup | null>(null)
  const [membership, setMembership] = useState<GroupMember | null>(null)
  const [members, setMembers] = useState<GroupMember[]>([])
  const [specialties, setSpecialties] = useState<Specialty[]>([])
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editName, setEditName] = useState('')
  const [editSpecialtyChoice, setEditSpecialtyChoice] = useState('')
  const [editSpecialtyName, setEditSpecialtyName] = useState('')
  const [editAdmissionYear, setEditAdmissionYear] = useState(yearOptions[0] ?? new Date().getFullYear())
  const [courseTitle, setCourseTitle] = useState('')
  const [courseTerm, setCourseTerm] = useState('')
  const [passingScore, setPassingScore] = useState('4')

  const canEdit = canEditGroupStructure(membership?.role)
  const selectedCourse = courses?.find((course) => course.id === selectedCourseId) ?? null

  async function reload() {
    setError('')
    try {
      const [groups, member, memberList, courseList, specialtyList] = await Promise.all([
        repository.listMyGroups(identity.userId),
        repository.getMembership(groupId, identity.userId),
        repository.listMembers(groupId),
        repository.listCourses(groupId),
        repository.listSpecialties(),
      ])
      const found = groups.find((item) => item.id === groupId) ?? null
      if (!found || !member) {
        setGroup(null)
        setMembership(null)
        setMembers([])
        setCourses([])
        setError('Группа недоступна или вы не состоите в ней')
        return
      }
      setGroup(found)
      setEditName(found.name)
      setEditSpecialtyChoice(found.specialtyId)
      setEditSpecialtyName(found.specialtyName)
      setEditAdmissionYear(found.admissionYear)
      setSpecialties(specialtyList)
      setMembership(member)
      setMembers(memberList)
      setCourses(courseList)
      setCourseTerm((current) => current || currentAcademicYear())
      setSelectedCourseId((current) => {
        if (current && courseList.some((course) => course.id === current)) return current
        return courseList[0]?.id ?? null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить группу')
      setCourses([])
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId, groupId])

  async function saveGroup(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const updated = await repository.updateGroup(identity.userId, groupId, {
        name: editName,
        admissionYear: editAdmissionYear,
        specialtyId: editSpecialtyChoice === NEW_SPECIALTY ? null : editSpecialtyChoice,
        specialtyName: editSpecialtyChoice === NEW_SPECIALTY ? editSpecialtyName : null,
      })
      setGroup(updated)
      setEditSpecialtyChoice(updated.specialtyId)
      setEditSpecialtyName(updated.specialtyName)
      setEditAdmissionYear(updated.admissionYear)
      setSpecialties(await repository.listSpecialties())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить группу')
    } finally {
      setBusy(false)
    }
  }

  async function createCourse(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const created = await repository.createCourse(identity.userId, {
        groupId,
        title: courseTitle.trim(),
        term: courseTerm.trim(),
        passingScore: Number(passingScore),
        gradingSupported: true,
      })
      setCourseTitle('')
      setSelectedCourseId(created.id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать курс')
    } finally {
      setBusy(false)
    }
  }

  const yearSelectOptions = useMemo(() => {
    const options = [...yearOptions]
    if (editAdmissionYear && !options.includes(editAdmissionYear)) options.unshift(editAdmissionYear)
    return options
  }, [yearOptions, editAdmissionYear])

  if (!groupId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <p role="alert">Не указан идентификатор группы.</p>
        <Link className="mt-4 inline-block underline" to="/groups">
          К списку групп
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link className="text-sm text-slate-600 underline-offset-2 hover:underline" to="/groups">
        ← Все группы
      </Link>

      {group ? (
        <header className="mt-4 space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">{group.name}</h1>
          <p className="text-slate-600">
            {formatGroupCohortLabel(group)}
            {membership ? ` · ваша роль: ${roleLabel(membership.role)}` : null}
            {` · участников: ${members.length}`}
          </p>
        </header>
      ) : (
        <p role="status" className="mt-4 text-slate-600">
          Загрузка группы…
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}

      {canEdit && group && (
        <form className="mt-6 space-y-3 rounded-md border border-slate-200 p-4" onSubmit={(e) => void saveGroup(e)}>
          <h2 className="text-lg font-semibold">Параметры группы</h2>
          <input
            className={fieldClass}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
            disabled={busy}
            aria-label="Название группы"
          />
          <label className="block text-sm text-slate-700">
            Специальность
            <select
              className={`${fieldClass} mt-1`}
              value={editSpecialtyChoice}
              onChange={(e) => setEditSpecialtyChoice(e.target.value)}
              required
              disabled={busy}
            >
              {specialties.map((specialty) => (
                <option key={specialty.id} value={specialty.id}>
                  {specialty.name}
                </option>
              ))}
              <option value={NEW_SPECIALTY}>Новая специальность…</option>
            </select>
          </label>
          {editSpecialtyChoice === NEW_SPECIALTY && (
            <input
              className={fieldClass}
              value={editSpecialtyName}
              onChange={(e) => setEditSpecialtyName(e.target.value)}
              required
              disabled={busy}
              placeholder="Название специальности"
              aria-label="Название специальности"
            />
          )}
          <label className="block text-sm text-slate-700">
            Год поступления
            <select
              className={`${fieldClass} mt-1`}
              value={editAdmissionYear}
              onChange={(e) => setEditAdmissionYear(Number(e.target.value))}
              required
              disabled={busy}
            >
              {yearSelectOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <button className={buttonClass} disabled={busy}>
            Сохранить
          </button>
        </form>
      )}

      <section className="mt-8 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Предметы</h2>
          {courses && courses.length > 0 && (
            <label className="text-sm text-slate-700">
              Выбранный курс{' '}
              <select
                className="ml-2 rounded-md border border-slate-300 px-2 py-1"
                value={selectedCourseId ?? ''}
                onChange={(e) => setSelectedCourseId(e.target.value || null)}
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                    {course.modules.length > 0 ? ` · ${formatModulesLabel(course.modules)}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {courses === null ? (
          <p role="status" className="text-slate-600">
            Загрузка предметов…
          </p>
        ) : courses.length === 0 ? (
          <p className="text-slate-600">В группе пока нет предметов.</p>
        ) : null}

        {canEdit && (
          <div className="space-y-4">
            <form
              className="grid gap-3 rounded-md border border-dashed border-slate-300 p-4 md:grid-cols-2"
              onSubmit={(e) => void createCourse(e)}
            >
              <h3 className="text-base font-semibold md:col-span-2">Добавить предмет</h3>
              <input
                className={fieldClass}
                placeholder="Название дисциплины"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                required
                disabled={busy}
              />
              <input
                className={fieldClass}
                placeholder="Период / термин"
                value={courseTerm}
                onChange={(e) => setCourseTerm(e.target.value)}
                required
                disabled={busy}
              />
              <input
                className={fieldClass}
                type="number"
                min={0}
                max={10}
                step="any"
                placeholder="Проходной балл"
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
                required
                disabled={busy}
              />
              <div className="md:col-span-2">
                <button className={buttonClass} disabled={busy}>
                  Создать предмет
                </button>
              </div>
            </form>

            <HseCourseImport
              repository={repository}
              userId={identity.userId}
              groupId={groupId}
              onImported={(course) => {
                setCourses((current) => {
                  const list = current ?? []
                  if (list.some((item) => item.id === course.id)) return list
                  return [...list, course].sort(
                    (a, b) => a.title.localeCompare(b.title, 'ru') || a.id.localeCompare(b.id),
                  )
                })
                setSelectedCourseId(course.id)
              }}
            />
          </div>
        )}

        {selectedCourse && (
          <div className="rounded-md border border-slate-200 p-4">
            <CourseStructure
              repository={repository}
              userId={identity.userId}
              course={selectedCourse}
              canEdit={canEdit}
              onCourseUpdated={(updated) => {
                setCourses((current) =>
                  current
                    ? current.map((course) => (course.id === updated.id ? updated : course))
                    : [updated],
                )
              }}
            />
          </div>
        )}

        {!canEdit && membership?.role === 'student' && (
          <p className="text-sm text-slate-600">
            Редактирование общей структуры доступно owner/editor. Вы видите те же предметы и элементы
            контроля, что и остальные участники.
          </p>
        )}
      </section>

      {membership && (
        <p className="mt-8 text-sm text-slate-500">
          Подсказка: личные оценки и план появятся в зонах C/D/E. Здесь только общая структура.
          {!canEdit ? null : (
            <>
              {' '}
              <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => void reload()}>
                Обновить данные
              </button>
            </>
          )}
        </p>
      )}
    </main>
  )
}

function roleLabel(role: GroupMember['role']): string {
  switch (role) {
    case 'owner':
      return 'владелец'
    case 'editor':
      return 'редактор'
    case 'student':
      return 'студент'
  }
}
