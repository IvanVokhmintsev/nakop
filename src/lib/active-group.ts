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

/** After login: dashboard of a remembered or first group; otherwise groups menu. */
export function resolveHomePath(
  groups: ReadonlyArray<{ id: string }>,
  rememberedGroupId: string | null,
): string {
  if (groups.length === 0) return '/groups'
  if (rememberedGroupId && groups.some((group) => group.id === rememberedGroupId)) {
    return `/g/${rememberedGroupId}`
  }
  return `/g/${groups[0]!.id}`
}
