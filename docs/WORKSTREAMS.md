# Workstreams — кто что берёт

Каждый участник берёт **один** открытый PR своей роли, пишет в комментарии:

`Беру в работу @github-username`

Пока PR в статусе draft и без assignee — он свободен. После комментария: назначьте себя assignee и переведите в Ready when работа начата (или оставьте draft до готовности к ревью).

## Команда из 3 + ИИ-агенты

Роли A/B/C/E уже в `main`. Открыты **D** (Planner, PR #5 · @voaad) и **F** (QA, PR #12).

| Человек | Стартовая зона | PR / ветка |
|---|---|---|
| 1 — интегратор | contracts, миграции, ревью, merge queue | отдельный contract-PR при необходимости |
| 2 | **D** Planner | PR #5 |
| + любой свободный | **F** QA / Integration | PR #12 · `cursor/role-f-qa-898d` |

Auto-merge: владелец один раз `./scripts/enable-agent-automation.sh`; дальше ready PR на `cursor/*` + зелёный CI → workflow `Queue auto-merge` (`docs/GITHUB_AUTO_MERGE.md`).

После merge D: подключить `Planner` из `@/features/planner` в `src/pages/PlannerPage.tsx` (сейчас empty-заглушка).

| Роль | PR | Ветка | Зона |
|---|---|---|---|
| A — Data/Auth | #2 (merged) | `cursor/role-a-data-auth-0cf0` | `supabase/`, `src/data/*-repository*`, `src/lib/supabase*`, `src/features/auth` |
| B — Groups/Courses | #3 (merged) | `cursor/role-b-groups-courses-0cf0` | `src/features/groups`, `src/features/courses` |
| C — Grades | #4 (merged) | `cursor/role-c-grades-0cf0` | `src/domain/grade-engine*`, `src/features/grades` |
| D — Planner | #5 | `cursor/role-d-planner-0cf0` | `src/domain/priority-engine*`, `scheduling*`, `src/features/planner` |
| E — Dashboard/UX | #6 (merged) | `cursor/role-e-dashboard-0cf0` | `src/pages`, `src/app`, `src/components` |
| F — QA / Integration | #12 | `cursor/role-f-qa-898d` | `e2e/`, demo script, README polish, RLS two-account check |

## Промпт для Cursor Cloud Agent

```
Возьми свободный workstream-PR своей зоны (draft без assignee).
Прочитай ZONE.md и AGENTS.md. Работай только в файлах зоны.
Не трогай types.ts / repositories.ts / supabase migrations.
Перед сдачей: npm run typecheck && npm run test && npm run build.
Сними draft (Ready), когда готово — Queue auto-merge подхватит зелёный CI.
```

## Правила антидубля

1. Не коммитьте в чужую ветку/зону.
2. `types.ts` / `repositories.ts` / уже применённые migrations — только через отдельный contract-PR.
3. Промпт для Cursor/ChatGPT: работать **только** в файлах своей зоны; сначала прочитать `ZONE.md` в папке.
4. Перед стартом: `git fetch && git checkout <ветка> && git pull`.

См. также `CONTRIBUTING.md`, `AGENTS.md`, `docs/IMPLEMENTATION_PLAN.md`.
