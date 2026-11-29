import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { primaryActionClass } from '@/components/ui/button'
import { Link } from 'react-router-dom'
import { AppChrome } from '@/app/AppChrome'
import { createRepository } from '@/data/create-repository'
import { formatGroupCohortLabel, type EnrolledCohort } from '@/data/repositories'
import { admissionYearOptions } from '@/domain/admission-year'
import type { Specialty, StudyGroup } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { clearActiveGroupId, readActiveGroupId, writeActiveGroupId } from '@/lib/active-group'

const fieldClass = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonClass = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50'
const NEW_SPECIALTY = '__new__'

export function GroupsHome({ identity }: { identity: AuthIdentity }) {
  const repository = useMemo(() => createRepository(), [])
  const yearOptions = useMemo(() => admissionYearOptions(), [])
  const [groups, setGroups] = useState<StudyGroup[] | null>(null)
  const [joinable, setJoinable] = useState<StudyGroup[]>([])
  const [cohorts, setCohorts] = useState<EnrolledCohort[]>([])
  const [cohortId, setCohortId] = useState('')
  const [specialties, setSpecialties] = useState<Specialty[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [leavingGroupId, setLeavingGroupId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [specialtyChoice, setSpecialtyChoice] = useState('')
  const [specialtyName, setSpecialtyName] = useState('')
  const [admissionYear, setAdmissionYear] = useState(yearOptions[Math.min(2, yearOptions.length - 1)] ?? new Date().getFullYear())
  const [joinGroupId, setJoinGroupId] = useState('')

  const selectedCohort = cohorts.find(cohort => cohort.id === cohortId)
  const myGroups = groups?.filter(group => group.cohortId === cohortId) ?? []
  const availableGroups = joinable.filter(group => group.cohortId === cohortId)
  const selectedGroup = availableGroups.find(group => group.id === joinGroupId) ?? availableGroups[0]

  async function reload(preferredCohortId?: string) {
    setError('')
    try {
      const [mine, catalog, specialtyList, enrolled] = await Promise.all([
        repository.listMyGroups(identity.userId),
        repository.listJoinableGroups(identity.userId),
        repository.listSpecialties(),
        repository.listMyCohorts(identity.userId),
      ])
      setGroups(mine)
      setJoinable(catalog)
      setSpecialties(specialtyList)
      setCohorts(enrolled)
      setCohortId(current => {
        const preferred = preferredCohortId || current || mine.find(group => group.id === readActiveGroupId())?.cohortId
        return enrolled.find(cohort => cohort.id === preferred)?.id ?? enrolled[0]?.id ?? ''
      })
      setSpecialtyChoice((current) => {
        if (current === NEW_SPECIALTY) return current
        if (current && specialtyList.some((item) => item.id === current)) return current
        return specialtyList[0]?.id ?? NEW_SPECIALTY
      })
      setJoinGroupId((current) => (catalog.some((group) => group.id === current) ? current : catalog[0]?.id ?? ''))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить группы')
      setGroups([])
      setJoinable([])
      setCohorts([])
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId, repository])

  async function joinCohort(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const joinedId = await repository.joinCohort(identity.userId, {
        admissionYear,
        specialtyId: specialtyChoice === NEW_SPECIALTY ? null : specialtyChoice,
        specialtyName: specialtyChoice === NEW_SPECIALTY ? specialtyName : null,
      })
      setSpecialtyName('')
      await reload(joinedId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось вступить в поток')
    } finally {
      setBusy(false)
    }
  }

  async function leaveCohort(id: string) {
    setBusy(true)
    setError('')
    try {
      await repository.leaveCohort(identity.userId, id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выйти из потока')
    } finally {
      setBusy(false)
    }
  }

  async function createGroup(event: FormEvent) {
    event.preventDefault()
    if (!selectedCohort) return
    setBusy(true)
    setError('')
    try {
      await repository.createGroup(identity.userId, {
        name,
        admissionYear: selectedCohort.admissionYear,
        specialtyId: selectedCohort.specialtyId,
      })
      setName('')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать группу')
    } finally {
      setBusy(false)
    }
  }

  async function joinGroup(event: FormEvent) {
    event.preventDefault()
    if (!selectedGroup) return
    setBusy(true)
    setError('')
    try {
      await repository.joinGroup(identity.userId, selectedGroup.id)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось вступить в группу')
    } finally {
      setBusy(false)
    }
  }

  async function confirmLeave(groupId: string) {
    setBusy(true)
    setError('')
    try {
      await repository.leaveGroup(identity.userId, groupId)
      if (readActiveGroupId() === groupId) clearActiveGroupId()
      setLeavingGroupId(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось покинуть группу')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen">
      <AppChrome
        identity={identity}
        active="groups"
        activeGroupId={groups?.[0] ? readActiveGroupId() ?? groups[0].id : null}
      />
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Группы</h1>
      <p className="mt-2 text-slate-600">
        Выберите поток по специальности и году поступления, чтобы увидеть его группы.
      </p>
      <p className="mt-1 text-sm text-slate-500">
        Режим: {identity.mode === 'supabase' ? 'Supabase' : 'локальное демо'}
      </p>

      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}

      {!groups && !error && <p role="status" className="mt-6">Загружаем потоки…</p>}
      {groups && (
        <section className="mt-6 space-y-4 border-y border-slate-200 py-4" aria-labelledby="cohorts-heading">
          <h2 id="cohorts-heading" className="text-lg font-semibold">Мои потоки</h2>
          {selectedCohort && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="active-cohort" className="text-sm text-slate-700">Текущий поток</label>
                <select id="active-cohort" className={fieldClass} value={cohortId}
                  disabled={busy} onChange={event => setCohortId(event.target.value)}>
                  {cohorts.map(cohort => (
                    <option key={cohort.id} value={cohort.id}>{cohort.admissionYear} · {cohort.specialtyName}</option>
                  ))}
                </select>
              </div>
              {myGroups.length === 0 && <button type="button" className="min-h-10 text-sm text-slate-700 underline"
                disabled={busy} onClick={() => void leaveCohort(selectedCohort.id)}>Покинуть поток</button>}
            </div>
          )}
          <details open={cohorts.length === 0}>
            <summary className="cursor-pointer font-medium text-indigo-800">Выбрать {cohorts.length ? 'ещё один поток' : 'свой поток'}</summary>
            <form aria-label="Вступление в поток" className="mt-3 max-w-md space-y-3" onSubmit={event => void joinCohort(event)}>
              <div className="text-sm text-slate-700">
                <label htmlFor="cohort-specialty">Специальность</label>
                <select
                  className={`${fieldClass} mt-1`}
                  id="cohort-specialty"
                  value={specialtyChoice}
                  onChange={(e) => setSpecialtyChoice(e.target.value)}
                  required
                >
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.id}>
                      {specialty.name}
                    </option>
                  ))}
                  <option value={NEW_SPECIALTY}>Новая специальность…</option>
                </select>
              </div>
              {specialtyChoice === NEW_SPECIALTY && (
                <input
                  className={fieldClass}
                  placeholder="Название специальности"
                  aria-label="Название специальности"
                  value={specialtyName}
                  onChange={(e) => setSpecialtyName(e.target.value)}
                  required
                />
              )}
              <div className="text-sm text-slate-700">
                <label htmlFor="cohort-year">Год поступления</label>
                <select
                  className={`${fieldClass} mt-1`}
                  id="cohort-year"
                  value={admissionYear}
                  onChange={(e) => setAdmissionYear(Number(e.target.value))}
                  required
                >
                  {yearOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <button className={buttonClass} disabled={busy || !specialtyChoice}>Вступить в поток</button>
            </form>
          </details>
        </section>
      )}

      {selectedCohort && (
        <>
          {groups && groups.length > 0 && <Link className={`${primaryActionClass} mt-6`} to="/today">Открыть общий календарь</Link>}
          <section className="mt-8">
            <h2 className="text-lg font-semibold">Мои группы</h2>
            {myGroups.length === 0 ? (
              <p className="mt-2 text-slate-600">В этом потоке у вас пока нет групп.</p>
            ) : (
              <ul id="my-groups" tabIndex={-1} className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                {myGroups.map((group) => {
                  const confirming = leavingGroupId === group.id
                  return (
                    <li key={group.id} className="py-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <Link
                            className="font-medium text-slate-900 underline-offset-2 hover:underline"
                            to={`/g/${group.id}`}
                            onClick={() => writeActiveGroupId(group.id)}
                          >
                            {group.name}
                          </Link>
                          <div className="mt-0.5 text-sm text-slate-600">{formatGroupCohortLabel(group)}</div>
                        </div>
                        {!confirming ? (
                          <button
                            type="button"
                            className="shrink-0 text-sm text-red-600 underline-offset-2 hover:text-red-700 hover:underline disabled:opacity-50"
                            disabled={busy}
                            onClick={() => setLeavingGroupId(group.id)}
                          >
                            Покинуть
                          </button>
                        ) : null}
                      </div>
                      {confirming ? (
                        <div
                          role="group"
                          aria-label={`Подтверждение выхода из «${group.name}»`}
                          className="mt-3 rounded-md bg-slate-50 px-3 py-3"
                        >
                          <p className="text-sm text-slate-700">
                            Покинуть «{group.name}»? Личные оценки по курсам этой группы останутся у вас.
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                              disabled={busy}
                              onClick={() => void confirmLeave(group.id)}
                            >
                              {busy ? 'Выходим…' : 'Покинуть группу'}
                            </button>
                            <button
                              type="button"
                              className="rounded-md px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-200/70 disabled:opacity-50"
                              disabled={busy}
                              onClick={() => setLeavingGroupId(null)}
                            >
                              Отмена
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="mt-10 grid gap-8 md:grid-cols-2">
            <form className="space-y-3" onSubmit={(e) => void createGroup(e)}>
              <h2 className="text-lg font-semibold">Создать группу</h2>
              <input
                className={fieldClass}
                id="new-group"
                placeholder="Название группы"
                aria-label="Название группы"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <button className={buttonClass} disabled={busy}>
                Создать
              </button>
            </form>

            <form className="space-y-3" onSubmit={(e) => void joinGroup(e)}>
              <h2 className="text-lg font-semibold">Вступить в группу</h2>
              {availableGroups.length === 0 ? (
                <p className="text-sm text-slate-600">Нет доступных групп для вступления.</p>
              ) : (
                <div className="text-sm text-slate-700">
                  <label htmlFor="join-group">Группа</label>
                  <select
                    className={`${fieldClass} mt-1`}
                    id="join-group"
                    value={selectedGroup?.id ?? ''}
                    onChange={(e) => setJoinGroupId(e.target.value)}
                    required
                  >
                    {availableGroups.map((group) => (
                      <option key={group.id} value={group.id}>
                        {group.name} · {formatGroupCohortLabel(group)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <button className={buttonClass} disabled={busy || availableGroups.length === 0}>
                Вступить
              </button>
            </form>
          </section>
        </>
      )}
    </main>
    </div>
  )
}
