# Зона B — Groups / Courses

**PR:** role-b · ветка `cursor/role-b-groups-courses-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [ ] UC-01: список групп, создание, приглашение, вступление (через repo API)
- [ ] UC-02: курсы и assessments, сумма весов, source note/url, unsupported flag
- [ ] Редакторский UI только для owner/editor; student — read-only структура
- [ ] Хуки/компоненты только в `src/features/groups` и `src/features/courses`

## Зависимости

Мокать `AdssRepository` в Story/dev, пока зона A не смержена; не копировать SQL.

## Не трогать

`supabase/`, `grade-engine`, `priority-engine`, `features/grades|planner`, личные оценки.

## Проверка

`npm run typecheck && npm run test && npm run build`
