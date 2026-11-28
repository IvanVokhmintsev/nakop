import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { canEditGroupStructure, formatGroupCohortLabel } from '@/data/repositories'
import { currentAcademicYear } from '@/domain/academic-year'
import { admissionYearOptions } from '@/domain/admission-year'
import type { Course, GroupMember, Specialty, StudyGroup } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { formatModulesLabel } from '@/domain/hse-modules'
import { HseCourseImport } from '@/features/courses'

const fieldClass = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonClass = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50'
const secondaryButtonClass =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 disabled:opacity-50'
const NEW_SPECIALTY = '__new__'

export function GroupWorkspace({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  return <GroupWorkspaceView key={JSON.stringify([groupId, identity.userId])} identity={identity} groupId={groupId} />
}

function GroupWorkspaceView({ identity, groupId }: { identity: AuthIdentity; groupId: string }) {
  const [params] = useSearchParams()
  const addingCourse = params.get('add') === 'course'
  const navigate = useNavigate()
  const repository = useMemo(() => createRepository(), [])
  const yearOptions = useMemo(() => admissionYearOptions(), [])
  const [group, setGroup] = useState<StudyGroup | null>(null)
  const [membership, setMembership] = useState<GroupMember | null>(null)
  const [members, setMembers] = useState<GroupMember[]>([])
  const [specialties, setSpecialties] = useState<Specialty[]>([])
  const [courses, setCourses] = useState<Course[] | null>(null)
  const [createMethod, setCreateMethod] = useState<'manual' | 'import'>('manual')
  const [notice, setNotice] = useState('')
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
    setNotice('')
    setBusy(true)
    setError('')
    try {
      const updated = await repository.updateGroup(identity.userId, groupId, {
        name: editName,
        admissionYear: editAdmissionYear,
        specialtyId: editSpecialtyChoice === NEW_SPECIALTY ? null : editSpecialtyChoice,
        specialtyName: editSpecialtyChoice === NEW_SPECIALTY ? editSpecialtyName : null,
      })
      setNotice('Параметры группы сохранены')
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
    setNotice('')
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
      navigate(`/g/${groupId}/courses/${created.id}?view=structure`)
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
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Курсы</h1>
        {group && <p className="mt-1 break-words text-slate-600">{group.name} · {formatGroupCohortLabel(group)}</p>}
      </header>
      {error && <div role="alert" className="text-red-800">{error}</div>}
      {!group && error && <Link className="underline" to="/groups">Все группы</Link>}
      {!error && courses === null && <p role="status">Загружаем курсы…</p>}
      {group && courses && (
        <>
          {courses.length > 0 ? (
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {courses.map(course => (
                <li key={course.id}>
                  <Link className="group flex items-center justify-between gap-4 rounded px-4 py-3 hover:bg-indigo-50 focus-visible:outline-indigo-700"
                    to={`/g/${groupId}/courses/${course.id}`}>
                    <span className="min-w-0 break-words">
                      <span className="block font-semibold text-indigo-900 group-hover:underline">{course.title}</span>
                      <span className="text-sm text-slate-600">{course.term}{course.modules.length > 0 && ` · ${formatModulesLabel(course.modules)}`}</span>
                    </span>
                    <span aria-hidden="true" className="text-xl text-slate-500">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p>{canEdit ? 'Добавьте первый курс группы.' : 'Курсов пока нет. Их добавляет владелец или редактор группы.'}</p>}
          {canEdit && <details open={addingCourse} className="rounded-lg border border-slate-300 bg-white p-4">
            <summary className="cursor-pointer font-semibold">Добавить курс</summary>
            <label className="my-4 grid gap-1 text-sm">Способ добавления
              <select className={fieldClass} value={createMethod} onChange={event => setCreateMethod(event.target.value === 'import' ? 'import' : 'manual')}>
                <option value="manual">Вручную</option>
                <option value="import">Импорт из ВШЭ</option>
              </select>
            </label>
            {createMethod === 'manual' ? (
              <form
                className="grid gap-3 rounded-md border border-dashed border-slate-300 p-4 md:grid-cols-2"
                onSubmit={(e) => void createCourse(e)}
              >
                <label className="grid gap-1 text-sm">Название дисциплины
                  <input
                    className={fieldClass}
                    autoFocus={addingCourse}
                    value={courseTitle}
                    onChange={(e) => setCourseTitle(e.target.value)}
                    required
                    disabled={busy}
                  />
                </label>
                <label className="grid gap-1 text-sm">Учебный период
                  <input
                    className={fieldClass}
                    value={courseTerm}
                    onChange={(e) => setCourseTerm(e.target.value)}
                    required
                    disabled={busy}
                  />
                </label>
                <label className="grid gap-1 text-sm">Проходной балл
                  <input
                    className={fieldClass}
                    type="number"
                    min={0}
                    max={10}
                    step="any"
                    value={passingScore}
                    onChange={(e) => setPassingScore(e.target.value)}
                    required
                    disabled={busy}
                  />
                </label>
                <div className="md:col-span-2">
                  <button className={buttonClass} disabled={busy}>
                    Создать курс
                  </button>
                </div>
              </form>
            ) : <HseCourseImport repository={repository} userId={identity.userId} groupId={groupId}
              onImported={course => navigate(`/g/${groupId}/courses/${course.id}?view=structure`)} />}
          </details>}
          <details className="border-t border-slate-200 pt-3">
            <summary className="cursor-pointer py-2 text-sm font-medium">Параметры группы</summary>
            <p className="text-sm text-slate-600">{membership && roleLabel(membership.role)} · участников: {members.length}</p>
            {canEdit && (
              <form className="mt-6 space-y-3 rounded-md border border-slate-200 p-4" onSubmit={(e) => void saveGroup(e)}>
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
            {notice && <p role="status">{notice}</p>}
            <button type="button" className={secondaryButtonClass} disabled={busy} onClick={() => void reload()}>Обновить данные</button>
          </details>
        </>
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
