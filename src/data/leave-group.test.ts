// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from '@/data/demo-repository'
import { admissionYearOptions } from '@/domain/admission-year'

function createMemoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

describe('leaveGroup', () => {
  it('removes membership and returns the group to joinable catalog', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [specialty] = await repo.listSpecialties()
    await repo.joinCohort(DEMO_USER_ID, { specialtyId: specialty!.id, admissionYear: admissionYearOptions()[0]! })
    const { group } = await repo.createGroup(DEMO_USER_ID, {
      name: 'Временная',
      specialtyId: specialty!.id,
      admissionYear: admissionYearOptions()[0]!,
    })
    await repo.joinCohort('student-1', group)
    await repo.joinGroup('student-1', group.id)
    expect((await repo.listMyGroups('student-1')).some((item) => item.id === group.id)).toBe(true)

    await repo.leaveGroup('student-1', group.id)

    expect(await repo.getMembership(group.id, 'student-1')).toBeNull()
    expect((await repo.listMyGroups('student-1')).some((item) => item.id === group.id)).toBe(false)
    expect((await repo.listJoinableGroups('student-1')).some((item) => item.id === group.id)).toBe(true)
  })

  it('promotes another member when the sole owner leaves', async () => {
    const repo = createDemoRepository(createMemoryStorage())
    const [specialty] = await repo.listSpecialties()
    await repo.joinCohort(DEMO_USER_ID, { specialtyId: specialty!.id, admissionYear: admissionYearOptions()[0]! })
    const { group } = await repo.createGroup(DEMO_USER_ID, {
      name: 'С передачей',
      specialtyId: specialty!.id,
      admissionYear: admissionYearOptions()[0]!,
    })
    await repo.joinCohort('student-2', group)
    await repo.joinGroup('student-2', group.id)

    await repo.leaveGroup(DEMO_USER_ID, group.id)

    expect(await repo.getMembership(group.id, DEMO_USER_ID)).toBeNull()
    const nextOwner = await repo.getMembership(group.id, 'student-2')
    expect(nextOwner?.role).toBe('owner')
  })
})
