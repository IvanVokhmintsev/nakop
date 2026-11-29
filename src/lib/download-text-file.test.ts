// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadTextFile } from './download-text-file'

describe('downloadTextFile', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates an object URL and clicks a temporary download anchor', () => {
    const createObjectURL = vi.fn(() => 'blob:mock')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })

    const click = vi.fn()
    const remove = vi.fn()
    const anchor = {
      href: '',
      download: '',
      rel: '',
      click,
      remove,
    } as unknown as HTMLAnchorElement
    const createElement = vi.spyOn(document, 'createElement').mockReturnValue(anchor)
    const append = vi.spyOn(document.body, 'append').mockImplementation(() => {})

    downloadTextFile('adss-deadlines.ics', 'BEGIN:VCALENDAR', 'text/calendar;charset=utf-8')

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(createElement).toHaveBeenCalledWith('a')
    expect(anchor.download).toBe('adss-deadlines.ics')
    expect(anchor.href).toBe('blob:mock')
    expect(append).toHaveBeenCalledWith(anchor)
    expect(click).toHaveBeenCalledOnce()
    expect(remove).toHaveBeenCalledOnce()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
  })
})
