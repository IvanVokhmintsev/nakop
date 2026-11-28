import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { academicYearOptions, currentAcademicYear } from '@/domain/academic-year'
import type { StudyGroup } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'

const fieldClass = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonClass = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50'

export function GroupsHome({ identity }: { identity: AuthIdentity }) {
  const repository = useMemo(() => createRepository(), [])
  const yearOptions = useMemo(() => academicYearOptions(), [])
  const [groups, setGroups] = useState<StudyGroup[] | null>(null)
  const [joinable, setJoinable] = useState<StudyGroup[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [year, setYear] = useState(currentAcademicYear())
  const [joinGroupId, setJoinGroupId] = useState('')

  async function reload() {
    setError('')
    try {
      const [mine, catalog] = await Promise.all([
        repository.listMyGroups(identity.userId),
        repository.listJoinableGroups(identity.userId),
      ])
      setGroups(mine)
      setJoinable(catalog)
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
        academicYear: year,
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

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <p className="text-sm font-medium tracking-wide text-slate-500">ADSS</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Мои учебные группы</h1>
      <p className="mt-2 text-slate-600">
        Режим: {identity.mode === 'supabase' ? 'Supabase' : 'локальное демо'}
      </p>

      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Группы</h2>
        {groups === null ? (
          <p role="status" className="mt-2 text-slate-600">
            Загрузка…
          </p>
        ) : groups.length === 0 ? (
          <p className="mt-2 text-slate-600">Пока нет групп. Создайте новую или вступите в существующую.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {groups.map((group) => (
              <li key={group.id} className="rounded-md border border-slate-200 px-3 py-2">
                <Link className="font-medium underline-offset-2 hover:underline" to={`/g/${group.id}`}>
                  {group.name}
                </Link>
                <div className="text-sm text-slate-600">{group.academicYear}</div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 grid gap-8 md:grid-cols-2">
        <form className="space-y-3" onSubmit={(e) => void createGroup(e)}>
          <h2 className="text-lg font-semibold">Создать группу</h2>
          <input
            className={fieldClass}
            placeholder="Название"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <label className="block text-sm text-slate-700">
            Учебный год
            <select
              className={`${fieldClass} mt-1`}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              required
            >
              {yearOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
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
                value={joinGroupId}
                onChange={(e) => setJoinGroupId(e.target.value)}
                required
              >
                {joinable.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name} · {group.academicYear}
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
  )
}
