import { Fragment, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase'
import {
  readDemoSession,
  registerDemoAccount,
  signInDemoAccount,
  signOutDemoAccount,
  type DemoSession,
} from './demo-auth'

export interface AuthIdentity {
  userId: string
  mode: 'supabase' | 'demo'
}

interface AuthGateProps {
  children: (identity: AuthIdentity) => ReactNode
}

const inputStyle = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonStyle = 'rounded-md bg-slate-900 px-4 py-2 text-white disabled:opacity-50'

function authMessage(error: AuthError): string {
  switch (error.code) {
    case 'invalid_credentials': return 'Проверьте email и пароль'
    case 'email_not_confirmed': return 'Подтвердите email по ссылке из письма'
    case 'weak_password': return 'Выберите более надёжный пароль'
    case 'user_already_exists': return 'Аккаунт с таким email уже зарегистрирован'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Слишком много попыток. Попробуйте чуть позже'
    default: return 'Не удалось выполнить запрос. Попробуйте ещё раз'
  }
}

function AuthFormShell({
  registration,
  busy,
  message,
  error,
  onSubmit,
  onToggleMode,
  demoBanner,
}: {
  registration: boolean
  busy: boolean
  message: string
  error: string
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onToggleMode: () => void
  demoBanner?: string
}) {
  return (
    <section className="mx-auto max-w-sm px-4 py-12">
      <p className="mb-2 text-sm font-medium tracking-wide text-slate-500">ADSS</p>
      <h1 className="mb-2 text-2xl font-semibold">
        {registration ? 'Регистрация' : 'Вход'}
      </h1>
      <p className="mb-5 text-sm text-slate-600">
        Без аккаунта действия в приложении недоступны.
      </p>
      {demoBanner && (
        <p role="status" className="mb-4 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-950">
          {demoBanner}
        </p>
      )}
      <form className="space-y-4" onSubmit={onSubmit}>
        <label className="block">
          Email
          <input className={inputStyle} name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block">
          Пароль
          <input
            className={inputStyle}
            name="password"
            type="password"
            required
            autoComplete={registration ? 'new-password' : 'current-password'}
            minLength={registration ? 6 : undefined}
          />
        </label>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button className={buttonStyle} disabled={busy}>
          {registration ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </form>
      <button type="button" className="mt-4 underline" disabled={busy} onClick={onToggleMode}>
        {registration ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
      </button>
    </section>
  )
}

function SignedInChrome({
  busy,
  error,
  onSignOut,
  children,
}: {
  busy: boolean
  error: string
  onSignOut: () => void
  children: ReactNode
}) {
  return (
    <>
      <div className="flex items-center justify-end gap-3 border-b border-slate-200 px-4 py-2">
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button type="button" className={buttonStyle} disabled={busy} onClick={onSignOut}>
          Выйти
        </button>
      </div>
      {children}
    </>
  )
}

function EmailAuth({ client, children }: AuthGateProps & { client: SupabaseClient }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [registration, setRegistration] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (next) {
        setMessage('')
        setError('')
      }
    })
    return () => subscription.unsubscribe()
  }, [client])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) }
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = registration
        ? await client.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: window.location.origin + window.location.pathname },
          })
        : await client.auth.signInWithPassword(credentials)
      if (result.error) setError(authMessage(result.error))
      else if (registration && !result.data.session) {
        setMessage('Проверьте почту и подтвердите email по ссылке из письма.')
      }
    } catch {
      setError('Не удалось связаться с сервисом авторизации')
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const result = await client.auth.signOut({ scope: 'local' })
      if (result.error) setError(authMessage(result.error))
      else setRegistration(false)
    } catch {
      setError('Не удалось выйти. Попробуйте ещё раз')
    } finally {
      setBusy(false)
    }
  }

  if (session === undefined) return <p role="status" className="px-4 py-8">Проверяем сеанс…</p>
  if (session) {
    return (
      <SignedInChrome busy={busy} error={error} onSignOut={() => void signOut()}>
        <Fragment key={session.user.id}>
          {children({ userId: session.user.id, mode: 'supabase' })}
        </Fragment>
      </SignedInChrome>
    )
  }

  return (
    <AuthFormShell
      registration={registration}
      busy={busy}
      message={message}
      error={error}
      onSubmit={(event) => void submit(event)}
      onToggleMode={() => {
        setRegistration(!registration)
        setMessage('')
        setError('')
      }}
    />
  )
}

function DemoAuth({ children }: AuthGateProps) {
  const [session, setSession] = useState<DemoSession | null | undefined>(undefined)
  const [registration, setRegistration] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setSession(readDemoSession())
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))
    setBusy(true)
    setError('')
    try {
      const next = registration
        ? await registerDemoAccount(email, password)
        : await signInDemoAccount(email, password)
      setSession(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить вход')
    } finally {
      setBusy(false)
    }
  }

  function signOut() {
    signOutDemoAccount()
    setSession(null)
    setRegistration(false)
    setError('')
  }

  if (session === undefined) return <p role="status" className="px-4 py-8">Проверяем сеанс…</p>
  if (session) {
    return (
      <SignedInChrome busy={busy} error={error} onSignOut={signOut}>
        <Fragment key={session.userId}>
          {children({ userId: session.userId, mode: 'demo' })}
        </Fragment>
      </SignedInChrome>
    )
  }

  return (
    <AuthFormShell
      registration={registration}
      busy={busy}
      message=""
      error={error}
      demoBanner="Локальное демо: зарегистрируйтесь в этом браузере. Данные не синхронизируются между устройствами."
      onSubmit={(event) => void submit(event)}
      onToggleMode={() => {
        setRegistration(!registration)
        setError('')
      }}
    />
  )
}

export function AuthGate({ children }: AuthGateProps) {
  let client: SupabaseClient | null
  try {
    client = getSupabase()
  } catch {
    return (
      <p role="alert" className="px-4 py-8 text-red-700">
        Проверьте URL Supabase и публичный ключ приложения.
      </p>
    )
  }

  if (client) return <EmailAuth client={client}>{children}</EmailAuth>
  return <DemoAuth>{children}</DemoAuth>
}
