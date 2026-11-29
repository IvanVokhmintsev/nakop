// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { createDemoRepository, DEMO_USER_ID } from './demo-repository'

it('opens the group catalog only after joining its cohort and blocks leaving while still in a group', async () => {
  localStorage.clear()
  const repository = createDemoRepository()
  const [group] = await repository.listMyGroups(DEMO_USER_ID)
  const userId = 'new-member'
  const input = { specialtyId: group!.specialtyId, admissionYear: group!.admissionYear }
  expect(await repository.listJoinableGroups(userId)).toEqual([])
  await expect(repository.joinGroup(userId, group!.id)).rejects.toThrow()
  await expect(repository.createGroup(userId, { ...input, name: 'Демо' })).rejects.toThrow()
  const cohortId = await repository.joinCohort(userId, input)
  expect(cohortId).toBe(group!.cohortId)
  expect((await repository.listJoinableGroups(userId)).map(row => row.id)).toContain(group!.id)
  await repository.joinGroup(userId, group!.id)
  await expect(repository.leaveCohort(userId, cohortId)).rejects.toThrow()
  await repository.leaveGroup(userId, group!.id)
  await repository.leaveCohort(userId, cohortId)
  expect(await repository.listJoinableGroups(userId)).toEqual([])
  expect((await repository.listMyCohorts(DEMO_USER_ID)).map(row => row.id)).toContain(cohortId)
})
