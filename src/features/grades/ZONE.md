# Зона C — Grades / Grade Engine

**PR:** role-c · ветка `cursor/role-c-grades-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [ ] Добить P0 Vitest из SPEC §11 для `grade-engine` (все кейсы)
- [ ] UI: цель курса, статусы, actual/expected, null ≠ 0
- [ ] Панель GradeSummary (диапазон, required average, blocking, scenario)
- [ ] Кнопка «подставить 7 во все неизвестные» с явной подписью сценария
- [ ] Код только в `src/domain/grade-engine*`, `validation*`, `src/features/grades`

## Не трогать

Planner/priority, supabase migrations, groups/courses structure editor.

## Проверка

`npm run typecheck && npm run test && npm run build`
