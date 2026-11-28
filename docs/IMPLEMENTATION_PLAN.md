# План реализации MVP (команда)

Порядок интеграции обязателен. Реализация внутри зоны — параллельно на контрактах.

## Фаза 0 — Bootstrap (этот PR)

- [x] SPEC / AGENTS / CONTRIBUTING / Cursor rules / CI / PR template
- [x] `types.ts` + `repositories.ts`
- [x] Черновики Grade / Priority Engine
- [ ] Согласовать и не ломать контракты без отдельного PR

## Фаза 1 — Data / Auth (роль A)

- Migrations + RLS для всех таблиц SPEC §4–5
- RPC `create_group` / `join_group` / rotate invite
- `supabase-repository.ts` + demo adapter
- Seed «Демо ВШБ»

## Фаза 2 — Groups / Courses (роль B)

- UC-01, UC-02 UI
- Редактор курсов/assessments, сумма весов, source notes

## Фаза 3 — Grades (роль C)

- Довести Grade Engine + Vitest P0 (SPEC §11)
- Личные оценки, цели, сценарии

## Фаза 4 — Planner (роль D)

- Довести Priority Engine + feasibility/EDF + Vitest P0
- Capacity UI, конфликты

## Фаза 5 — Dashboard (роль E)

- «Что делать сегодня», risks, empty/error
- Адаптив 375px

## Фаза 6 — QA (роль F)

- Два аккаунта + RLS
- Playwright smoke + `typecheck` / `test` / `build`
- Demo script из SPEC §14
- Чеклист: `e2e/ZONE.md` · ветка `cursor/role-f-qa-898d`

SHOULD (reviews, CSV import) — только после MUST end-to-end.
