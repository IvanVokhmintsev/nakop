import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import { currentHseModule } from '@/domain/hse-modules'
import type { AuthIdentity } from '@/features/auth'
import { NakopOverview, loadNakopData, type NakopData } from '@/features/nakop'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusBlock'

export function NakopPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  return <NakopView key={groupId} identity={identity} groupId={groupId} />
}

function NakopView({ identity, groupId }: { identity: AuthIdentity; groupId: string }) {
  const repository = useMemo(() => createRepository(), [])
  const currentModule = useMemo(() => currentHseModule(), [])
  const [data, setData] = useState<NakopData | null>(null)
  const [error, setError] = useState('')
  const [showOthers, setShowOthers] = useState(false)

  async function reload() {
    setError('')
    try {
      setData(await loadNakopData(repository, identity.userId, groupId))
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Не удалось загрузить накоп')
    }
  }

  useEffect(() => {
    void reload()
  }, [identity.userId, groupId, repository])

  if (!groupId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <ErrorBlock>Не указан идентификатор группы.</ErrorBlock>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Накоп</h1>
        <p className="text-sm text-slate-600">
          Текущий вклад оценённых работ по каждому предмету. Откройте курс, чтобы ввести оценки и
          увидеть живой прогноз.
        </p>
      </header>

      {error ? (
        <ErrorBlock className="mt-4" onRetry={() => void reload()}>
          {error}
        </ErrorBlock>
      ) : null}
      {!data && !error ? <LoadingBlock className="mt-4">Считаем накоп…</LoadingBlock> : null}

      {data ? (
        <div className="mt-6">
          {data.rows.every((row) => row.assessmentCount === 0) ? (
            <EmptyBlock title="Пока нечего считать">
              <p>Добавьте элементы контроля в курсах — накоп появится здесь.</p>
              <Link className="font-medium underline-offset-2 hover:underline" to={`/g/${groupId}/courses`}>
                К курсам
              </Link>
            </EmptyBlock>
          ) : (
            <NakopOverview
              data={data}
              groupId={groupId}
              currentModule={currentModule}
              showOthers={showOthers}
              onShowOthersChange={setShowOthers}
            />
          )}
        </div>
      ) : null}
    </main>
  )
}
