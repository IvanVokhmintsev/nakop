# Зона E — Dashboard / UX / Routing

**PR:** role-e · ветка `cursor/role-e-dashboard-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [ ] React Router: `/login`, `/groups`, `/g/:groupId`, courses, course detail, planner
- [ ] Dashboard: блок «Что делать сегодня» + риски + конфликты + empty states
- [ ] Layout, боковая навигация, русские loading/error
- [ ] Адаптив 375px без горизонтального скролла страницы
- [ ] Собирать готовые feature-экспорты; не копировать бизнес-логику в pages

## Не трогать

`supabase/`, domain engines (только вызов), внутренности features чужих зон — только импорт public API.

## Проверка

`npm run typecheck && npm run test && npm run build`
