/** Local multi-account auth for demo mode (no Supabase). Passwords are hashed in-browser. */

const ACCOUNTS_KEY = 'adss-demo-accounts-v1'
const SESSION_KEY = 'adss-demo-session-v1'

export interface DemoAccount {
  userId: string
  email: string
  passwordHash: string
}

export interface DemoSession {
  userId: string
  email: string
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function hashPassword(password: string, email: string) {
  const material = new TextEncoder().encode(`${email.trim().toLowerCase()}\0${password}`)
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', material)))
}

function readAccounts(storage: Storage): DemoAccount[] {
  const raw = storage.getItem(ACCOUNTS_KEY)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as DemoAccount[] : []
  } catch {
    return []
  }
}

function writeAccounts(storage: Storage, accounts: DemoAccount[]) {
  storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

export function readDemoSession(storage: Storage = localStorage): DemoSession | null {
  const raw = storage.getItem(SESSION_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as DemoSession
    if (!parsed?.userId || !parsed?.email) return null
    return parsed
  } catch {
    return null
  }
}

function writeSession(storage: Storage, session: DemoSession | null) {
  if (!session) storage.removeItem(SESSION_KEY)
  else storage.setItem(SESSION_KEY, JSON.stringify(session))
}

export async function registerDemoAccount(
  email: string,
  password: string,
  storage: Storage = localStorage,
): Promise<DemoSession> {
  const normalized = email.trim().toLowerCase()
  if (!normalized || !normalized.includes('@')) throw new Error('Укажите корректный email')
  if (password.length < 6) throw new Error('Выберите более надёжный пароль')
  const accounts = readAccounts(storage)
  if (accounts.some((account) => account.email === normalized)) {
    throw new Error('Аккаунт с таким email уже зарегистрирован')
  }
  const account: DemoAccount = {
    userId: crypto.randomUUID(),
    email: normalized,
    passwordHash: await hashPassword(password, normalized),
  }
  writeAccounts(storage, [...accounts, account])
  const session = { userId: account.userId, email: account.email }
  writeSession(storage, session)
  return session
}

export async function signInDemoAccount(
  email: string,
  password: string,
  storage: Storage = localStorage,
): Promise<DemoSession> {
  const normalized = email.trim().toLowerCase()
  const accounts = readAccounts(storage)
  const account = accounts.find((item) => item.email === normalized)
  if (!account) throw new Error('Проверьте email и пароль')
  const hash = await hashPassword(password, normalized)
  if (hash !== account.passwordHash) throw new Error('Проверьте email и пароль')
  const session = { userId: account.userId, email: account.email }
  writeSession(storage, session)
  return session
}

export function signOutDemoAccount(storage: Storage = localStorage) {
  writeSession(storage, null)
}
