# Workstreams — кто что берёт

Каждый участник берёт **один** открытый PR своей роли, пишет в комментарии:

`Беру в работу @github-username`

Пока PR в статусе draft и без assignee — он свободен. После комментария: назначьте себя assignee и переведите в Ready when работа начата (или оставьте draft до готовности к ревью).

## Команда из 3 + ИИ-агенты

Роль A (Data/Auth) уже в `main`. Параллельно берите **три** зоны, не пять сразу:

| Человек | Стартовая зона | PR / ветка |
|---|---|---|
| 1 — интегратор | contracts, миграции, ревью, merge | отдельный contract-PR при необходимости |
| 2 | **B** Groups/Courses **или** **C** Grades | PR #3 / #4 |
| 3 | **D** Planner **или** **E** Dashboard | PR #5 / #6 |

Рекомендуемый старт: **B + C + D**. Dashboard (E) — когда engines дают данные.  
Auto-merge: см. `docs/GITHUB_AUTO_MERGE.md` (включает только владелец репо).

| Роль | PR | Ветка | Зона |
|---|---|---|---|
| A — Data/Auth | #2 (merged) | `cursor/role-a-data-auth-0cf0` | `supabase/`, `src/data/*-repository*`, `src/lib/supabase*`, `src/features/auth` |
| B — Groups/Courses | #3 | `cursor/role-b-groups-courses-0cf0` | `src/features/groups`, `src/features/courses` |
| C — Grades | #4 | `cursor/role-c-grades-0cf0` | `src/domain/grade-engine*`, `src/features/grades` |
| D — Planner | #5 | `cursor/role-d-planner-0cf0` | `src/domain/priority-engine*`, `scheduling*`, `src/features/planner` |
| E — Dashboard/UX | #6 | `cursor/role-e-dashboard-0cf0` | `src/pages`, `src/app`, `src/components` |

## Правила антидубля

1. Не коммитьте в чужую ветку/зону.
2. `types.ts` / `repositories.ts` / уже применённые migrations — только через отдельный contract-PR.
3. Промпт для Cursor/ChatGPT: работать **только** в файлах своей зоны; сначала прочитать `ZONE.md` в папке.
4. Перед стартом: `git fetch && git checkout <ветка> && git pull`.

См. также `CONTRIBUTING.md`, `AGENTS.md`, `docs/IMPLEMENTATION_PLAN.md`.
