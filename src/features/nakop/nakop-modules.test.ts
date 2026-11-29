import { describe, expect, it } from 'vitest'
import {
  courseEndingModule,
  courseTouchesModule,
  filterNakopRowsByModule,
  groupNakopRowsByEndingModule,
} from './nakop-modules'

function row(title: string, modules: number[]) {
  return { course: { id: title, title, modules } }
}

describe('courseEndingModule', () => {
  it('returns the last module of the offering', () => {
    expect(courseEndingModule([1, 2])).toBe(2)
    expect(courseEndingModule([3])).toBe(3)
    expect(courseEndingModule([2, 1, 4])).toBe(4)
  })

  it('returns null when modules are unknown', () => {
    expect(courseEndingModule([])).toBeNull()
  })
})

describe('courseTouchesModule', () => {
  it('treats a course as active when it is taught in the current module', () => {
    expect(courseTouchesModule([1, 2], 2)).toBe(true)
    expect(courseTouchesModule([1], 2)).toBe(false)
    expect(courseTouchesModule([2], 2)).toBe(true)
  })

  it('keeps every course active when the calendar module is unknown', () => {
    expect(courseTouchesModule([3], null)).toBe(true)
  })
})

describe('filterNakopRowsByModule', () => {
  const rows = [
    row('Data', [1]),
    row('Strategy', [1, 2]),
    row('Security', [3]),
  ]

  it('keeps only courses that touch the current module by default', () => {
    expect(filterNakopRowsByModule(rows, { currentModule: 2, showOthers: false }).map((item) => item.course.title)).toEqual([
      'Strategy',
    ])
  })

  it('returns all courses when the checkbox is on', () => {
    expect(filterNakopRowsByModule(rows, { currentModule: 2, showOthers: true })).toHaveLength(3)
  })
})

describe('groupNakopRowsByEndingModule', () => {
  it('groups накоп under the module where the course ends', () => {
    const sections = groupNakopRowsByEndingModule([
      row('Data', [1]),
      row('Strategy', [1, 2]),
      row('Tech', [2]),
      row('Security', [3]),
      row('Unknown', []),
    ])

    expect(sections.map((section) => section.key)).toEqual([1, 2, 3, 'unknown'])
    expect(sections[0]!.label).toBe('1 модуль')
    expect(sections[1]!.rows.map((item) => item.course.title)).toEqual(['Strategy', 'Tech'])
    expect(sections[3]!.label).toBe('Модуль не указан')
  })
})
