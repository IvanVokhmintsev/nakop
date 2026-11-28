import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'
import { createRepository } from '@/data/create-repository'
import type { AuthIdentity } from '@/features/auth'
import { Planner } from '@/features/planner'

export function PlannerPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  const [repo] = useState(createRepository)
  const membership = useQuery({
    queryKey: ['planner-membership', identity.userId, groupId],
    queryFn: () => repo.getMembership(groupId, identity.userId),
    enabled: Boolean(groupId),
    staleTime: 0,
  })

  if (groupId && membership.isSuccess && !membership.isFetching && membership.data) {
    return (
      <main>
        <Planner repo={repo} userId={identity.userId} groupId={groupId} />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      {!groupId || (membership.isSuccess && !membership.isFetching) ? (
        <ErrorBlock>
          Планировщик доступен участникам группы.{' '}
          <Link className="font-medium underline underline-offset-2" to="/groups">
            Перейти к группам
          </Link>
        </ErrorBlock>
      ) : membership.isError ? (
        <ErrorBlock onRetry={() => void membership.refetch()}>Не удалось проверить доступ к группе.</ErrorBlock>
      ) : (
        <LoadingBlock>Проверяем доступ к группе…</LoadingBlock>
      )}
    </main>
  )
}
