import { useEffect, useMemo, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import type { AuthIdentity } from '@/features/auth'
import { readActiveGroupId, resolveHomePath } from '@/lib/active-group'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'

/** Lands signed-in users on nearest-deadlines dashboard, not the groups admin menu. */
export function HomeRedirect({ identity }: { identity: AuthIdentity }) {
  const repository = useMemo(() => createRepository(), [])
  const [target, setTarget] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const groups = await repository.listMyGroups(identity.userId)
        if (cancelled) return
        setTarget(resolveHomePath(groups, readActiveGroupId()))
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Не удалось определить стартовый экран')
        setTarget('/groups')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [identity.userId, repository])

  if (!target) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        {error ? <ErrorBlock>{error}</ErrorBlock> : null}
        <LoadingBlock>Открываем ближайшие дедлайны…</LoadingBlock>
      </main>
    )
  }

  return <Navigate to={target} replace />
}
