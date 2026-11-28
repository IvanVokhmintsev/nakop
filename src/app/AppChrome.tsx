import { Link } from 'react-router-dom'
import type { AuthIdentity } from '@/features/auth'
import { cn } from '@/lib/utils'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap',
    isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70',
  )

/** Top nav for routes outside `/g/:groupId` (today + groups). */
export function AppChrome({
  identity,
  active,
  activeGroupId,
}: {
  identity: AuthIdentity
  active: 'today' | 'groups'
  activeGroupId: string | null
}) {
  const base = activeGroupId ? `/g/${activeGroupId}` : null

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">ADSS</p>
          <p className="truncate text-sm text-slate-600">
            Режим {identity.mode === 'demo' ? 'демо' : 'Supabase'}
          </p>
        </div>
        <nav aria-label="Разделы приложения" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          <Link to="/today" className={linkClass({ isActive: active === 'today' })}>
            Сегодня
          </Link>
          {base ? (
            <>
              <Link to={`${base}/courses`} className={linkClass({ isActive: false })}>
                Курсы
              </Link>
              <Link to={`${base}/nakop`} className={linkClass({ isActive: false })}>
                Накоп
              </Link>
              <Link to={`${base}/planner`} className={linkClass({ isActive: false })}>
                План
              </Link>
            </>
          ) : null}
          <Link to="/groups" className={linkClass({ isActive: active === 'groups' })}>
            Группы
          </Link>
        </nav>
      </div>
    </header>
  )
}
