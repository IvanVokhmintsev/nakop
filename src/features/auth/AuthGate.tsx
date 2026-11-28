import { Fragment, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { DEMO_USER_ID } from '@/data/demo-repository'
import { getSupabase } from '@/lib/supabase'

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
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Слишком много попыток. Попробуйте чуть позже'
    default: return 'Не удалось выполнить запрос. Попробуйте ещё раз'
  }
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

  if (session === undefined) return <p role="status">Проверяем сеанс…</p>
  if (session) {
    return (
      <>
        <div className="flex items-center justify-end gap-3 px-4 py-2">
          {error && <p role="alert">{error}</p>}
          <button type="button" className={buttonStyle} disabled={busy} onClick={() => void signOut()}>
            Выйти
          </button>
        </div>
        <Fragment key={session.user.id}>
          {children({ userId: session.user.id, mode: 'supabase' })}
        </Fragment>
      </>
    )
  }

  return (
    <section className="mx-auto max-w-sm px-4 py-12">
      <h1 className="mb-5 text-2xl font-semibold">{registration ? 'Регистрация в ADSS' : 'Вход в ADSS'}</h1>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <label className="block">
          Email
          <input className={inputStyle} name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block">
          Пароль
          <input className={inputStyle} name="password" type="password" required
            autoComplete={registration ? 'new-password' : 'current-password'}
            minLength={registration ? 6 : undefined} />
        </label>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <button className={buttonStyle} disabled={busy}>
          {registration ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </form>
      <button type="button" className="mt-4 underline" disabled={busy} onClick={() => {
        setRegistration(!registration)
        setMessage('')
        setError('')
      }}>
        {registration ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт'}
      </button>
    </section>
  )
}

export function AuthGate({ children }: AuthGateProps) {
  let client: SupabaseClient | null
  try {
    client = getSupabase()
  } catch {
    return <p role="alert">Проверьте URL Supabase и публичный ключ приложения.</p>
  }

  if (client) return <EmailAuth client={client}>{children}</EmailAuth>
  return (
    <>
      <p role="status" className="bg-amber-100 px-4 py-2 text-amber-950">
        Демо-режим. Один локальный пользователь, данные хранятся в этом браузере.
      </p>
      {children({ userId: DEMO_USER_ID, mode: 'demo' })}
    </>
  )
}
