import { useEffect, useState } from 'react'
import { AuthGate, type AuthIdentity } from '@/features/auth'
import { createRepository } from '@/data/create-repository'
import type { StudyGroup } from '@/domain/types'

function SignedInHome({ identity }: { identity: AuthIdentity }) {
  const [groups, setGroups] = useState<StudyGroup[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [year, setYear] = useState('2025/2026')
  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [joinToken, setJoinToken] = useState('')

  async function reload() {
    setError('')
    try {
      const repo = createRepository()
      setGroups(await repo.listMyGroups(identity.userId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить группы')
      setGroups([])
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId])

  async function createGroup(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setInviteToken(null)
    try {
      const result = await createRepository().createGroup(identity.userId, {
        name,
        academicYear: year,
      })
      setInviteToken(result.inviteToken)
      setName('')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать группу')
    } finally {
      setBusy(false)
    }
  }

  async function joinGroup(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await createRepository().joinGroup(identity.userId, joinToken.trim())
      setJoinToken('')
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

      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Группы</h2>
        {groups === null ? (
          <p role="status" className="mt-2 text-slate-600">Загрузка…</p>
        ) : groups.length === 0 ? (
          <p className="mt-2 text-slate-600">Пока нет групп. Создайте или вступите по приглашению.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {groups.map((group) => (
              <li key={group.id} className="rounded-md border border-slate-200 px-3 py-2">
                <div className="font-medium">{group.name}</div>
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
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            placeholder="Название"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            placeholder="Учебный год"
            value={year}
            onChange={(e) => setYear(e.target.value)}
            required
          />
          <button
            className="rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50"
            disabled={busy}
          >
            Создать
          </button>
          {inviteToken && (
            <p className="break-all rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              Токен приглашения (сохраните сейчас): {inviteToken}
            </p>
          )}
        </form>

        <form className="space-y-3" onSubmit={(e) => void joinGroup(e)}>
          <h2 className="text-lg font-semibold">Вступить по приглашению</h2>
          <input
            className="w-full rounded-md border border-slate-300 px-3 py-2"
            placeholder="Токен приглашения"
            value={joinToken}
            onChange={(e) => setJoinToken(e.target.value)}
            required
          />
          <button
            className="rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50"
            disabled={busy}
          >
            Вступить
          </button>
        </form>
      </section>
    </main>
  )
}

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AuthGate>{(identity) => <SignedInHome identity={identity} />}</AuthGate>
    </div>
  )
}
