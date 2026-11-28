# Зона B — Groups / Courses

**PR:** role-b · ветка `cursor/role-b-groups-courses-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [x] UC-01: список групп, создание, открытое вступление, правка метаданных (через repo API)
- [x] UC-02: курсы и assessments, сумма весов, source note/url (unsupported flag в UI снят — см. DEVIATIONS)
- [x] Редакторский UI только для owner/editor; student — read-only структура
- [x] Хуки/компоненты только в `src/features/groups` и `src/features/courses`

## Зависимости

Роль A смержена: используем `createRepository()` / demo + supabase адаптеры. Не копировать SQL.

## Не трогать

`supabase/`, `grade-engine`, `priority-engine`, `features/grades|planner`, личные оценки.

## Проверка

`npm run typecheck && npm run test && npm run build`
