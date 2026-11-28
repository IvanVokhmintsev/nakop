# Зона B — Courses / Assessments (часть Groups/Courses)

См. также `src/features/groups/ZONE.md`. Ветка: `cursor/role-b-groups-courses-0cf0`.

## Фокус этой папки

- [x] Таблица/форма курса и элементов контроля
- [x] Индикатор суммы `weight_bps` (блок прогноза если ≠ 10000)
- [x] Источник и updated_at
- [x] Импорт с публичной карточки HSE (`HseCourseImport` + `npm run parse:hse`)
  - domain: `hse-grading-formula`, `hse-course-html`, `hse-course-import`
  - пример формулы: https://www.hse.ru/ba/bi/courses/1163603025.html
