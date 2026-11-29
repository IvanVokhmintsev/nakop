import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AppChrome } from '@/app/AppChrome'
import { createRepository } from '@/data/create-repository'
import type { AuthIdentity } from '@/features/auth'
import { moscowDateString } from '@/domain/scheduling'
import { readActiveGroupId } from '@/lib/active-group'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusBlock'
import { DeadlineCalendarBoard } from './DeadlineCalendarBoard'
import { TodayAddDeadline } from './TodayAddDeadline'
import { loadTodayDeadlines, type TodayDeadlinesData } from './load-today-deadlines'

export function TodayPage({ identity }: { identity: AuthIdentity }) {
  const repository = useMemo(() => createRepository(), [])
  const today = useMemo(() => moscowDateString(), [])
  const [data, setData] = useState<TodayDeadlinesData | null>(null)
  const [error, setError] = useState('')

  async function reload() {
    setError('')
    try {
      setData(await loadTodayDeadlines(repository, identity.userId, today))
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Не удалось загрузить дедлайны')
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId, today, repository])

  const activeGroupId = readActiveGroupId()
  const activeGroup =
    data?.groups.find((group) => group.id === activeGroupId) ?? data?.groups[0] ?? null

  return (
    <div className="min-h-screen">
      <AppChrome identity={identity} active="today" activeGroupId={activeGroup?.id ?? null} />
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
        <header className="space-y-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Сегодня</h1>
            <p className="text-sm text-slate-600">
              Дедлайны ваших групп и потоков.
              {data && data.groups.length > 0
                ? ` Сейчас подключено групп: ${data.groups.length}.`
                : ''}
            </p>
          </div>
          {data && data.courses.length > 0 ? (
            <TodayAddDeadline
              repository={repository}
              userId={identity.userId}
              courses={data.courses}
              preferredGroupId={activeGroup?.id ?? null}
              onCreated={() => reload()}
            />
          ) : null}
        </header>

        {error ? (
          <ErrorBlock className="mt-4" onRetry={() => void reload()}>
            {error}
          </ErrorBlock>
        ) : null}
        {!data && !error ? <LoadingBlock className="mt-4">Собираем дедлайны…</LoadingBlock> : null}

        {data && !data.hasCohorts ? (
          <EmptyBlock className="mt-6" title="Пока нет потоков">
            <p>Вступите в поток, чтобы увидеть его общие дедлайны и выбрать группу.</p>
            <Link className="font-medium underline-offset-2 hover:underline" to="/groups">
              К группам
            </Link>
          </EmptyBlock>
        ) : null}

        {data && data.hasCohorts ? (
          <>
            <DeadlineCalendarBoard
              today={data.today}
              nearest={data.deadlines.nearest}
              following={data.deadlines.following}
              userId={identity.userId}
              subtitle="У каждого дедлайна указано, откуда он добавлен."
            />
            {activeGroup ? (
              <p className="mt-6 text-sm text-slate-600">
                Открыть группу:{' '}
                <Link
                  className="font-medium underline-offset-2 hover:underline"
                  to={`/g/${activeGroup.id}`}
                >
                  {activeGroup.name}
                </Link>
              </p>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  )
}
