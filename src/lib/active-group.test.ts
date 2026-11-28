import { describe, expect, it } from 'vitest'
import { resolveHomePath } from './active-group'

describe('resolveHomePath', () => {
  it('sends users without groups to the groups menu', () => {
    expect(resolveHomePath([], 'any')).toBe('/groups')
  })

  it('opens the unified today calendar when the user has groups', () => {
    expect(resolveHomePath([{ id: 'g1' }, { id: 'g2' }], 'g2')).toBe('/today')
    expect(resolveHomePath([{ id: 'g1' }], null)).toBe('/today')
    expect(resolveHomePath([{ id: 'g1' }], 'gone')).toBe('/today')
  })
})
