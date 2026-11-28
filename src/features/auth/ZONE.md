# Зона A — Data / Auth / Supabase

**PR:** role-a · ветка `cursor/role-a-data-auth-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [x] SQL migrations по SPEC §4 (все таблицы, CHECK, FK, индексы)
- [x] RLS deny-by-default + политики SPEC §5
- [x] RPC: `create_group`, `join_group(group_id)`, `update_group` (без invite-токенов)
- [x] `src/lib/supabase.ts` — только publishable/anon key
- [x] `src/data/supabase-repository.ts` реализует `AdssRepository`
- [x] `src/data/demo-repository.ts` — явный single-user fallback
- [x] `supabase/seed.sql` — синтетический стенд «Бизнес-информатика, 4 курс», набор 2023
- [x] UI входа/регистрации в `src/features/auth` (минимум для UC-01)

## Не трогать

`src/features/groups|courses|grades|planner`, `pages/`, engines (кроме вызова из repo при необходимости типов).

## Проверка

`npm run typecheck && npm run test && npm run build`

## Подключение к приложению

`AuthGate` из `src/features/auth` оборачивает маршруты, которым нужен вход. Его render prop получает
`{ userId, mode }`. Создавайте один адаптер через `createRepository()` из `src/data/create-repository.ts`.
Ключи кэша для личных данных должны включать `userId`. Демо использует `DEMO_USER_ID` и localStorage
текущего браузера, экран помечает этот режим явно.

Для Supabase включите Email Auth и подтверждение email. В Supabase Auth → URL Configuration
добавьте адрес приложения в Redirect URLs (локально `http://localhost:5173/**`). Без ключей
или при `VITE_FORCE_DEMO=true` доступен локальный деморежим.

Примените миграции командой `npx supabase db reset` в локальном проекте. Она также загрузит
синтетический seed. Для проверки ограничений выполните команду, указав URL своей локальной БД.

```bash
psql "$LOCAL_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/role_a_rls.sql
```
