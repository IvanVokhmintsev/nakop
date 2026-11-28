import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { primaryActionClass } from '@/components/ui/button'
import { Link } from 'react-router-dom'
import { AppChrome } from '@/app/AppChrome'
import { createRepository } from '@/data/create-repository'
import { formatGroupCohortLabel } from '@/data/repositories'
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
  const [specialties, setSpecialties] = useState<Specialty[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [leavingGroupId, setLeavingGroupId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [specialtyChoice, setSpecialtyChoice] = useState('')
  const [specialtyName, setSpecialtyName] = useState('')
  const [admissionYear, setAdmissionYear] = useState(yearOptions[Math.min(2, yearOptions.length - 1)] ?? new Date().getFullYear())
  const [joinGroupId, setJoinGroupId] = useState('')

  async function reload() {
    setError('')
    try {
      const [mine, catalog, specialtyList] = await Promise.all([
        repository.listMyGroups(identity.userId),
        repository.listJoinableGroups(identity.userId),
        repository.listSpecialties(),
      ])
      setGroups(mine)
      setJoinable(catalog)
      setSpecialties(specialtyList)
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
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId, repository])

  async function createGroup(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await repository.createGroup(identity.userId, {
        name,
        admissionYear,
        specialtyId: specialtyChoice === NEW_SPECIALTY ? null : specialtyChoice,
        specialtyName: specialtyChoice === NEW_SPECIALTY ? specialtyName : null,
      })
      setName('')
      setSpecialtyName('')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать группу')
    } finally {
      setBusy(false)
    }
  }

  async function joinGroup(event: FormEvent) {
    event.preventDefault()
    if (!joinGroupId) return
    setBusy(true)
    setError('')
    try {
      await repository.joinGroup(identity.userId, joinGroupId)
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
        Создайте группу или вступите в существующую. Общий календарь дедлайнов — на экране «Сегодня».
      </p>
      <p className="mt-1 text-sm text-slate-500">
        Режим: {identity.mode === 'supabase' ? 'Supabase' : 'локальное демо'}
      </p>

      {groups && !error && (
        <div className="mt-4">
          {groups.length > 0 ? (
            <Link className={primaryActionClass} to="/today">Открыть общий календарь</Link>
          ) : joinable.length > 0 ? (
            <a className={primaryActionClass} href="#join-group">Выбрать группу для вступления</a>
          ) : (
            <a className={primaryActionClass} href="#new-group">Создать первую группу</a>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Мои группы</h2>
        {groups === null ? (
          <p role="status" className="mt-2 text-slate-600">
            Загрузка…
          </p>
        ) : groups.length === 0 ? (
          <p className="mt-2 text-slate-600">Пока нет групп. Создайте новую или вступите в существующую ниже.</p>
        ) : (
          <ul id="my-groups" tabIndex={-1} className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
            {groups.map((group) => {
              const confirming = leavingGroupId === group.id
              return (
                <li key={group.id} className="py-3">
                  <div className="flex items-start justify-between gap-4">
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
                        className="shrink-0 pt-0.5 text-sm text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline disabled:opacity-50"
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
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <label className="block text-sm text-slate-700">
            Специальность
            <select
              className={`${fieldClass} mt-1`}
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
          </label>
          {specialtyChoice === NEW_SPECIALTY && (
            <input
              className={fieldClass}
              placeholder="Название специальности"
              value={specialtyName}
              onChange={(e) => setSpecialtyName(e.target.value)}
              required
            />
          )}
          <label className="block text-sm text-slate-700">
            Год поступления
            <select
              className={`${fieldClass} mt-1`}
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
          </label>
          <p className="text-xs text-slate-500">
            Курс группы = специальность + год поступления. Предметы добавляются уже внутри группы.
          </p>
          <button className={buttonClass} disabled={busy}>
            Создать
          </button>
        </form>

        <form className="space-y-3" onSubmit={(e) => void joinGroup(e)}>
          <h2 className="text-lg font-semibold">Вступить в группу</h2>
          {joinable.length === 0 ? (
            <p className="text-sm text-slate-600">Нет доступных групп для вступления.</p>
          ) : (
            <label className="block text-sm text-slate-700">
              Группа
              <select
                className={`${fieldClass} mt-1`}
                id="join-group"
                value={joinGroupId}
                onChange={(e) => setJoinGroupId(e.target.value)}
                required
              >
                {joinable.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} · {formatGroupCohortLabel(group)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className={buttonClass} disabled={busy || joinable.length === 0}>
            Вступить
          </button>
        </form>
      </section>
    </main>
    </div>
  )
}
