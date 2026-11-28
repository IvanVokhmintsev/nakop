import seedSql from '../../supabase/seed.sql?raw'
import { describe, expect, it } from 'vitest'
import {
  BI4_ADMISSION_YEAR,
  BI4_COURSES,
  BI4_GRADE_COURSE_KEY,
  BI4_GROUP_NAME,
  BI4_SOURCE_NOTE,
  BI4_SPECIALTY_NAME,
} from './bi4-demo-seed'

describe('BI 4th-year demo seed', () => {
  it('uses program course titles, synthetic weights, and no effort minutes', () => {
    expect(BI4_GROUP_NAME).toBe('Бизнес-информатика, 4 курс')
    expect(BI4_SPECIALTY_NAME).toBe('Бизнес-информатика')
    expect(BI4_ADMISSION_YEAR).toBe(2023)
    expect(BI4_SOURCE_NOTE.toLowerCase()).toContain('синтетическ')

    const titles = BI4_COURSES.map((course) => course.title)
    expect(new Set(titles).size).toBe(titles.length)
    expect(titles).toEqual(expect.arrayContaining([
      'Стратегический менеджмент',
      'Введение в информационную безопасность',
      'Промпт-инжиниринг в задачах бизнес-аналитиков',
      'Управление цифровым продуктом',
      'Методы и средства совершенствования бизнес-процессов',
      'Управление клиентским опытом',
      'Преддипломная практика',
      'Подготовка и защита Project Proposal по теме ВКР',
      'Защита выпускной квалификационной работы',
    ]))

    const gradeCourse = BI4_COURSES.find((course) => course.courseKey === BI4_GRADE_COURSE_KEY)
    expect(gradeCourse?.assessments.map((item) => [item.title, item.weightBps, item.blockingMinScore])).toEqual([
      ['Контрольная', 3000, null],
      ['Проект', 3000, null],
      ['Экзамен', 4000, 4],
    ])

    for (const course of BI4_COURSES) {
      const weight = course.assessments.reduce((sum, item) => sum + item.weightBps, 0)
      expect(weight, course.title).toBe(10000)
      for (const assessment of course.assessments) {
        expect(assessment.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(assessment).not.toHaveProperty('defaultEffortMinutes')
      }
    }
  })

  it('mirrors the stand in supabase/seed.sql without effort minutes', () => {
    expect(seedSql).toContain(BI4_GROUP_NAME)
    expect(seedSql).toContain('2023')
    expect(seedSql).toContain(BI4_SPECIALTY_NAME)
    expect(seedSql).not.toContain('Демо ВШБ')
    expect(seedSql).not.toContain('default_effort_minutes')
    expect(seedSql).toContain('insert into public.deadlines')
    expect(seedSql).toContain('insert into public.assessment_deadlines')
    expect(seedSql).toContain(
      'insert into public.assessments (\n  id, course_id, title, weight_bps, is_required, module, blocking_min_score, source_note, source_url, updated_by',
    )
    for (const course of BI4_COURSES) {
      expect(seedSql).toContain(course.title)
    }
  })
})
