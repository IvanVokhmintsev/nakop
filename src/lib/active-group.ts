const STORAGE_KEY = 'adss.activeGroupId.v1'

export function readActiveGroupId(storage: Pick<Storage, 'getItem'> = localStorage): string | null {
  try {
    return storage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function writeActiveGroupId(
  groupId: string,
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  try {
    storage.setItem(STORAGE_KEY, groupId)
  } catch {
    // private mode / quota — ignore; redirect still works without persistence
  }
}

export function clearActiveGroupId(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

/** After login: unified deadlines when the user has groups; otherwise groups menu. */
export function resolveHomePath(
  groups: ReadonlyArray<{ id: string }>,
  _rememberedGroupId: string | null,
): string {
  if (groups.length === 0) return '/groups'
  return '/today'
}
