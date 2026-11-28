/**
 * Demo stand «Бизнес-информатика, 4 курс», набор 2023.
 * Course titles follow the 2026/2027 year-4 work plan on hse.ru/ba/bi,
 * the program passport, and the 4th-year digest.
 * Weights and due dates are synthetic. Effort minutes are intentionally absent.
 */

export const BI4_SPECIALTY_ID = '00000000-0000-4000-8000-000000000020'
export const BI4_COHORT_ID = '00000000-0000-4000-8000-000000000021'
export const BI4_GROUP_ID = '00000000-0000-4000-8000-000000000002'
export const BI4_GROUP_NAME = 'Бизнес-информатика, 4 курс'
export const BI4_SPECIALTY_NAME = 'Бизнес-информатика'
export const BI4_SPECIALTY_CODE = '38.03.05'
export const BI4_ADMISSION_YEAR = 2023
export const BI4_TERM = '2026/2027'
export const BI4_GRADE_COURSE_KEY = 'bi4-strategic-management'
export const BI4_SOURCE_NOTE =
  'Синтетические демо-данные. Название дисциплины — с hse.ru/ba/bi (учебный план 4 курса набора 2023, паспорт и дайджест). Веса и сроки условные.'
export const BI4_GRADING_NOTE =
  'Демо: линейные веса условные и не взяты из паспорта дисциплины.'

const PLAN_URL = 'https://www.hse.ru/ba/bi/learn_plans/'
const PASSPORT_URL = 'https://www.hse.ru/ba/bi/passport'
const DIGEST_URL = 'https://www.hse.ru/ba/bi/digest4'

export interface Bi4SeedAssessment {
  id: string
  title: string
  weightBps: number
  dueDate: string
  module: number
  blockingMinScore: number | null
}

export interface Bi4SeedCourse {
  id: string
  title: string
  courseKey: string
  modules: number[]
  sourceUrl: string
  assessments: Bi4SeedAssessment[]
}

function control(
  id: string,
  title: string,
  weightBps: number,
  dueDate: string,
  module: number,
  blockingMinScore: number | null = null,
): Bi4SeedAssessment {
  return { id, title, weightBps, dueDate, module, blockingMinScore }
}

function course(
  id: string,
  courseKey: string,
  title: string,
  modules: number[],
  sourceUrl: string,
  assessments: Bi4SeedAssessment[],
): Bi4SeedCourse {
  return { id, courseKey, title, modules, sourceUrl, assessments }
}

const attestation = (
  id: string,
  dueDate: string,
  module: number,
  title = 'Промежуточная аттестация',
) => [control(id, title, 10000, dueDate, module)]

export const BI4_COURSES: Bi4SeedCourse[] = [
  course(
    '00000000-0000-4000-8000-000000000030',
    'bi4-data-management',
    'Современный менеджмент данных',
    [1],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000110', '2026-10-20', 1),
  ),
  course(
    '00000000-0000-4000-8000-000000000031',
    BI4_GRADE_COURSE_KEY,
    'Стратегический менеджмент',
    [1, 2],
    PLAN_URL,
    [
      control('00000000-0000-4000-8000-000000000100', 'Контрольная', 3000, '2026-12-02', 2),
      control('00000000-0000-4000-8000-000000000101', 'Проект', 3000, '2026-12-16', 2),
      control('00000000-0000-4000-8000-000000000102', 'Экзамен', 4000, '2026-12-24', 2, 4),
    ],
  ),
  course(
    '00000000-0000-4000-8000-000000000032',
    'bi4-legal-literacy',
    'Правовая грамотность',
    [1, 2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000111', '2026-12-04', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000033',
    'bi4-psychology',
    'Психология',
    [1, 2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000112', '2026-12-08', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000034',
    'bi4-philosophy',
    'Философия',
    [1, 2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000113', '2026-12-11', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000035',
    'bi4-nis-analytics',
    'Научно-исследовательский семинар «Навыки подготовки ВКР. Информационная бизнес-аналитика»',
    [1, 2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000114', '2026-12-15', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000036',
    'bi4-nis-systems',
    'Научно-исследовательский семинар «Навыки подготовки ВКР. Управление информационными системами»',
    [1, 2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000115', '2026-12-18', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000037',
    'bi4-tech-entrepreneurship',
    'Технологическое предпринимательство',
    [2],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000116', '2026-12-22', 2),
  ),
  course(
    '00000000-0000-4000-8000-000000000038',
    'bi4-infosec',
    'Введение в информационную безопасность',
    [3],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000117', '2027-03-19', 3),
  ),
  course(
    '00000000-0000-4000-8000-000000000039',
    'bi4-prompt-engineering',
    'Промпт-инжиниринг в задачах бизнес-аналитиков',
    [3],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000118', '2027-03-24', 3),
  ),
  course(
    '00000000-0000-4000-8000-00000000003a',
    'bi4-stochastic',
    'Стохастические процессы в финансовом менеджменте',
    [3],
    PLAN_URL,
    attestation('00000000-0000-4000-8000-000000000119', '2027-03-26', 3),
  ),
  course(
    '00000000-0000-4000-8000-00000000003b',
    'bi4-digital-product',
    'Управление цифровым продуктом',
    [3],
    PASSPORT_URL,
    attestation('00000000-0000-4000-8000-00000000011a', '2027-03-29', 3),
  ),
  course(
    '00000000-0000-4000-8000-00000000003c',
    'bi4-bpm',
    'Методы и средства совершенствования бизнес-процессов',
    [3],
    PASSPORT_URL,
    attestation('00000000-0000-4000-8000-00000000011b', '2027-03-30', 3),
  ),
  course(
    '00000000-0000-4000-8000-00000000003d',
    'bi4-customer-experience',
    'Управление клиентским опытом',
    [3],
    PASSPORT_URL,
    attestation('00000000-0000-4000-8000-00000000011c', '2027-03-31', 3),
  ),
  course(
    '00000000-0000-4000-8000-00000000003e',
    'bi4-project-proposal',
    'Подготовка и защита Project Proposal по теме ВКР',
    [3],
    DIGEST_URL,
    attestation('00000000-0000-4000-8000-00000000011d', '2027-03-12', 3, 'Защита концепции'),
  ),
  course(
    '00000000-0000-4000-8000-00000000003f',
    'bi4-prediploma',
    'Преддипломная практика',
    [4],
    DIGEST_URL,
    attestation('00000000-0000-4000-8000-00000000011e', '2027-04-22', 4, 'Отчёт по практике'),
  ),
  course(
    '00000000-0000-4000-8000-000000000040',
    'bi4-thesis-prep',
    'Подготовка выпускной квалификационной работы',
    [4],
    DIGEST_URL,
    attestation('00000000-0000-4000-8000-00000000011f', '2027-05-14', 4, 'Промежуточная версия'),
  ),
  course(
    '00000000-0000-4000-8000-000000000041',
    'bi4-thesis-defense',
    'Защита выпускной квалификационной работы',
    [4],
    DIGEST_URL,
    attestation('00000000-0000-4000-8000-000000000120', '2027-06-16', 4, 'Защита'),
  ),
]
