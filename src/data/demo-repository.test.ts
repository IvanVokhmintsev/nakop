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

describe('demo repository', () => {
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
    await expect(reloaded.listAssessmentStates('another-user', ids)).resolves.toEqual([])
  })

  it('joins by group id without invite tokens and keeps the owner role', async () => {
    const storage = memoryStorage()
    const repo = createDemoRepository(storage)
    const studentId = '11111111-1111-4111-8111-111111111111'
    const { group } = await repo.createGroup(DEMO_USER_ID, { name: 'Демо: тест', academicYear: '2026/2027' })

    expect(await repo.listJoinableGroups(DEMO_USER_ID)).not.toContainEqual(expect.objectContaining({ id: group.id }))
    expect((await repo.listJoinableGroups(studentId)).some((item) => item.id === group.id)).toBe(true)

    const joined = await repo.joinGroup(studentId, group.id)
    expect(joined.membership.role).toBe('student')
    expect((await repo.joinGroup(studentId, group.id)).membership.role).toBe('student')
    expect(await repo.listMembers(group.id)).toHaveLength(2)

    const updated = await repo.updateGroup(DEMO_USER_ID, group.id, {
      name: 'Демо: обновлено',
      academicYear: '2025/2026',
    })
    expect(updated).toMatchObject({ name: 'Демо: обновлено', academicYear: '2025/2026' })
    await expect(repo.updateGroup(studentId, group.id, {
      name: 'Запрещено',
      academicYear: '2025/2026',
    })).rejects.toThrow()
  })
})
