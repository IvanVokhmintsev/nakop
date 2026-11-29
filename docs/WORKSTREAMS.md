# Workstreams — кто что берёт

Каждый участник берёт **один** открытый PR своей роли, пишет в комментарии:

`Беру в работу @github-username`

Пока PR в статусе draft и без assignee — он свободен. После комментария: назначьте себя assignee и переведите в Ready when работа начата (или оставьте draft до готовности к ревью).

## Команда из 3 + ИИ-агенты

Роли A/B/C/E уже в `main`. Открыт только **D** (Planner, PR #5 · @voaad).

| Человек | Стартовая зона | PR / ветка |
|---|---|---|
| 1 — интегратор | contracts, миграции, ревью, merge queue | отдельный contract-PR при необходимости |
| 2 | **D** Planner | PR #5 |
| 3+ | свободные pickup G–M | см. таблицу ниже и `docs/BACKLOG_PICKUP.md` |

## Свободные pickup (раздача идей)

Draft + без assignee = можно брать. Полная карта идей → PR: [`docs/BACKLOG_PICKUP.md`](./BACKLOG_PICKUP.md).

| ID | Тема | PR | Ветка | ZONE |
|---|---|---|---|---|
| G | UI дедлайнов (CRUD) | #44 | `cursor/pickup-deadlines-ui-8903` | `docs/pickup/deadlines-ui/ZONE.md` |
| H | Audience дедлайна (user/group/cohort) | #45 | `cursor/pickup-deadline-audience-8903` | `docs/pickup/deadline-audience/ZONE.md` |
| I | Вступление в поток → группы | #46 | `cursor/pickup-cohort-enrollment-8903` | `docs/pickup/cohort-enrollment/ZONE.md` |
| J | Оценка сложности предмета | #47 | `cursor/pickup-course-difficulty-8903` | `docs/pickup/course-difficulty/ZONE.md` |
| K | QA календаря (реальный пример) | #48 | `cursor/pickup-calendar-qa-8903` | `docs/pickup/calendar-qa/ZONE.md` |
| L | Capacity нужен ли в MVP? Решение B | #49 | `cursor/pickup-capacity-mvp-review-8903` | `docs/pickup/capacity-mvp-review/DECISION.md` |
| M | Презентация + демо-видео | #50 | `cursor/pickup-demo-presentation-8903` | `docs/pickup/demo-presentation/ZONE.md` |

Auto-merge: владелец один раз `./scripts/enable-agent-automation.sh`; дальше ready PR на `cursor/*` + зелёный CI → workflow `Queue auto-merge` (`docs/GITHUB_AUTO_MERGE.md`).

После merge D: подключить `Planner` из `@/features/planner` в `src/pages/PlannerPage.tsx` (сейчас empty-заглушка).

| Роль | PR | Ветка | Зона |
|---|---|---|---|
| A — Data/Auth | #2 (merged) | `cursor/role-a-data-auth-0cf0` | `supabase/`, `src/data/*-repository*`, `src/lib/supabase*`, `src/features/auth` |
| B — Groups/Courses | #3 (merged) | `cursor/role-b-groups-courses-0cf0` | `src/features/groups`, `src/features/courses` |
| C — Grades | #4 (merged) | `cursor/role-c-grades-0cf0` | `src/domain/grade-engine*`, `src/features/grades` |
| D — Planner | #5 | `cursor/role-d-planner-0cf0` | `src/domain/priority-engine*`, `scheduling*`, `src/features/planner` |
| E — Dashboard/UX | #6 (merged) | `cursor/role-e-dashboard-0cf0` | `src/pages`, `src/app`, `src/components` |

## Промпт для Cursor Cloud Agent

```
Сначала PR-first gate (.cursor/rules/pr-first.mdc):
если есть свободный workstream-PR зоны — займи его (комментарий + assignee);
если задача новая — ветка → push → сразу открыть tracking PR, и только потом править код.
Не откладывай открытие PR на конец хода.

Прочитай ZONE.md и AGENTS.md. Работай только в файлах зоны.
Не трогай types.ts / repositories.ts / supabase migrations.
Перед сдачей: npm run typecheck && npm run test && npm run build.
Сними draft (Ready), когда готово — Queue auto-merge подхватит зелёный CI.
```

## Правила антидубля

1. Не коммитьте в чужую ветку/зону.
2. `types.ts` / `repositories.ts` / уже применённые migrations — только через отдельный contract-PR.
3. Промпт для Cursor/ChatGPT: работать **только** в файлах своей зоны; сначала прочитать `ZONE.md` в папке.
4. Перед стартом новой задачи: проверить open/draft PR → ветка → push → открыть PR → затем код. Для существующего workstream: `git fetch && git checkout <ветка> && git pull`.

См. также `CONTRIBUTING.md`, `AGENTS.md`, `docs/IMPLEMENTATION_PLAN.md`.
