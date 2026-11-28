import { describe, expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'

function memoryStorage(): Storage {
  const values = new Map<string, string>()
  return {
    get length() { return values.size },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, value) },
  }
}

describe('single-user demo', () => {
  it('persists an explicit zero without replacing a missing score', async () => {
    const storage = memoryStorage()
    const repo = createDemoRepository(storage)
    const [group] = await repo.listMyGroups(DEMO_USER_ID)
    const [course] = await repo.listCourses(group!.id)
    const [graded, pending] = await repo.listAssessments(course!.id)
    const state = { expectedScore: null, effortMinutesOverride: null, remainingMinutes: null }

    await repo.upsertAssessmentState(DEMO_USER_ID, { ...state, assessmentId: graded!.id, status: 'graded', actualScore: 0 })
    await repo.upsertAssessmentState(DEMO_USER_ID, { ...state, assessmentId: pending!.id, status: 'pending', actualScore: null })
    await expect(repo.upsertAssessmentState(DEMO_USER_ID, {
      ...state, assessmentId: pending!.id, status: 'missed', actualScore: null,
    })).rejects.toThrow()

    const reloaded = createDemoRepository(storage)
    const ids = [graded!.id, pending!.id]
    expect((await reloaded.listAssessmentStates(DEMO_USER_ID, ids)).map(({ actualScore }) => actualScore)).toEqual([0, null])
    await expect(reloaded.listAssessmentStates('another-user', ids)).rejects.toThrow()
  })

  it('revokes the previous invitation and keeps the owner role', async () => {
    const storage = memoryStorage()
    const repo = createDemoRepository(storage)
    const { group, inviteToken } = await repo.createGroup(DEMO_USER_ID, { name: 'Демо: тест', academicYear: '2026-2027' })
    expect([...Array(storage.length)].some((_, index) =>
      storage.getItem(storage.key(index)!)?.includes(inviteToken),
    )).toBe(false)
    const rotated = await repo.rotateInvite(DEMO_USER_ID, group.id)

    await expect(repo.joinGroup(DEMO_USER_ID, inviteToken)).rejects.toThrow()
    expect((await repo.joinGroup(DEMO_USER_ID, rotated.inviteToken)).membership.role).toBe('owner')
    expect(await repo.listMembers(group.id)).toHaveLength(1)
  })
})
