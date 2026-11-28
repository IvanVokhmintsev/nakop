import { Link, useParams } from 'react-router-dom'
import type { AuthIdentity } from '@/features/auth'
import { EmptyBlock } from '@/components/StatusBlock'

/**
 * Public Planner export lives in role D (`src/features/planner`).
 * Until that workstream is on main, keep an honest empty state — no invented weekly plan UI.
 */
export function PlannerPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Недельный план</h1>
      <p className="mt-2 text-sm text-slate-600">
        Режим: {identity.mode === 'demo' ? 'локальное демо' : 'Supabase'}. Доступность на сегодня
        задаётся на дашборде; полный UI на 7 дней появится после merge зоны D.
      </p>
      <EmptyBlock className="mt-6" title="Планировщик ещё не подключён">
        <p>
          Когда `Planner` из `@/features/planner` будет в main, этот маршрут подключит public
          export. Сейчас не показываем вымышленный недельный график.
        </p>
        <Link className="font-medium underline-offset-2 hover:underline" to={`/g/${groupId}`}>
          Вернуться к «Что делать сегодня»
        </Link>
      </EmptyBlock>
    </main>
  )
}
