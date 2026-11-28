import { describe, expect, it } from 'vitest'
import { resolveHomePath } from './active-group'

describe('resolveHomePath', () => {
  it('sends users without groups to the groups menu', () => {
    expect(resolveHomePath([], 'any')).toBe('/groups')
  })

  it('opens the remembered group when still a member', () => {
    expect(
      resolveHomePath([{ id: 'g1' }, { id: 'g2' }], 'g2'),
    ).toBe('/g/g2')
  })

  it('falls back to the first group when memory is missing or stale', () => {
    expect(resolveHomePath([{ id: 'g1' }, { id: 'g2' }], null)).toBe('/g/g1')
    expect(resolveHomePath([{ id: 'g1' }], 'gone')).toBe('/g/g1')
  })
})
