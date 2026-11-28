# Workstreams — кто что берёт

Каждый участник берёт **один** открытый PR своей роли, пишет в комментарии:

`Беру в работу @github-username`

Пока PR в статусе draft и без assignee — он свободен. После комментария: назначьте себя assignee и переведите в Ready when работа начата (или оставьте draft до готовности к ревью).

| Роль | PR | Ветка | Зона |
|---|---|---|---|
| A — Data/Auth | (см. Issues/PRs · `role-a`) | `cursor/role-a-data-auth-0cf0` | `supabase/`, `src/data/*-repository*`, `src/lib/supabase*`, `src/features/auth` |
| B — Groups/Courses | `role-b` | `cursor/role-b-groups-courses-0cf0` | `src/features/groups`, `src/features/courses` |
| C — Grades | `role-c` | `cursor/role-c-grades-0cf0` | `src/domain/grade-engine*`, `src/features/grades` |
| D — Planner | `role-d` | `cursor/role-d-planner-0cf0` | `src/domain/priority-engine*`, `scheduling*`, `src/features/planner` |
| E — Dashboard/UX | `role-e` | `cursor/role-e-dashboard-0cf0` | `src/pages`, `src/app`, `src/components` |

## Правила антидубля

1. Не коммитьте в чужую ветку/зону.
2. `types.ts` / `repositories.ts` / уже применённые migrations — только через отдельный contract-PR.
3. Промпт для Cursor/ChatGPT: работать **только** в файлах своей зоны; сначала прочитать `ZONE.md` в папке.
4. Перед стартом: `git fetch && git checkout <ветка> && git pull`.

См. также `CONTRIBUTING.md`, `AGENTS.md`, `docs/IMPLEMENTATION_PLAN.md`.
