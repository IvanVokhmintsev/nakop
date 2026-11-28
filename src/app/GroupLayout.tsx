import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import type { AuthIdentity } from '@/features/auth'
import { writeActiveGroupId } from '@/lib/active-group'
import { cn } from '@/lib/utils'

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap',
    isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-200/70',
  )

export function GroupLayout({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  const base = `/g/${groupId}`
  const repository = useMemo(() => createRepository(), [])
  const [groupName, setGroupName] = useState('')

  useEffect(() => {
    if (!groupId) return
    writeActiveGroupId(groupId)
    let cancelled = false
    void repository.listMyGroups(identity.userId).then((groups) => {
      if (cancelled) return
      setGroupName(groups.find((group) => group.id === groupId)?.name ?? '')
    })
    return () => {
      cancelled = true
    }
  }, [groupId, identity.userId, repository])

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">ADSS</p>
            <p className="truncate text-sm text-slate-600">
              {groupName || 'Группа'} · режим {identity.mode === 'demo' ? 'демо' : 'Supabase'}
            </p>
          </div>
          <nav aria-label="Разделы приложения" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            <NavLink to="/today" className={linkClass}>
              Сегодня
            </NavLink>
            <NavLink to={base} className={linkClass} end>
              Группа
            </NavLink>
            <NavLink to={`${base}/courses`} className={linkClass}>
              Курсы
            </NavLink>
            <NavLink to={`${base}/nakop`} className={linkClass}>
              Накоп
            </NavLink>
            <NavLink to={`${base}/planner`} className={linkClass}>
              План
            </NavLink>
            <NavLink to="/groups" className={linkClass}>
              Группы
            </NavLink>
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  )
}
