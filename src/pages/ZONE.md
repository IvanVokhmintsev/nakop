# Зона E — Dashboard / UX / Routing

**PR:** role-e · ветка `cursor/role-e-dashboard-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [x] React Router: `/login`, `/groups`, `/g/:groupId`, courses, course detail, planner
- [x] Dashboard: блок «Что делать сегодня» + риски + конфликты + empty states
- [x] Layout, боковая навигация, русские loading/error
- [x] Адаптив 375px без горизонтального скролла страницы
- [x] Собирать готовые feature-экспорты; не копировать бизнес-логику в pages
  (Planner UI — честный empty до merge D; план «сегодня» через domain engines + repository)

## Не трогать

`supabase/`, domain engines (только вызов), внутренности features чужих зон — только импорт public API.

## Проверка

`npm run typecheck && npm run test && npm run build`
