# Зона A — Data / Auth / Supabase

**PR:** role-a · ветка `cursor/role-a-data-auth-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [ ] SQL migrations по SPEC §4 (все таблицы, CHECK, FK, индексы)
- [ ] RLS deny-by-default + политики SPEC §5
- [ ] RPC: `create_group`, `join_group`, rotate invite (hash токена)
- [ ] `src/lib/supabase.ts` — только publishable/anon key
- [ ] `src/data/supabase-repository.ts` реализует `AdssRepository`
- [ ] `src/data/demo-repository.ts` — явный single-user fallback
- [ ] `supabase/seed.sql` — синтетика «Демо ВШБ»
- [ ] UI входа/регистрации в `src/features/auth` (минимум для UC-01)

## Не трогать

`src/features/groups|courses|grades|planner`, `pages/`, engines (кроме вызова из repo при необходимости типов).

## Проверка

`npm run typecheck && npm run test && npm run build`
