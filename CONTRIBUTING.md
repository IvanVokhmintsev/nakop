# Совместная разработка ADSS

## Роли на спринте

| Роль | Зона | Не трогать без согласования |
|---|---|---|
| A — Data/Access | `supabase/`, RLS, auth RPC, deploy | UI-фичи |
| B — Groups/Courses | `features/groups`, `features/courses` | domain engines |
| C — Grades | `domain/grade-engine*`, `features/grades` | planner algorithm |
| D — Planner | `domain/priority-engine*`, `domain/scheduling*`, `features/planner` | grade formulas |
| E — UX/Dashboard | `pages/`, `components/`, empty/error states | SQL/RLS |

Контракты (`src/domain/types.ts`, `src/data/repositories.ts`) меняются только отдельным PR с ревью всех затронутых ролей.

## Ветки и PR

**Жёсткий gate** (подробно: `.cursor/rules/pr-first.mdc`) — до первой правки кода:

1. Проверить, что такого PR ещё нет (`gh pr list`, open/draft и связанные ветки). Если задача уже в работе — присоединиться к существующему PR, не открывать дубль.
2. Обновить `main`: `git pull origin main`.
3. Создать ветку `feat/<area>-short-name` или `cursor/<name>-0cf0`, запушить (допустим empty commit) и **сразу открыть tracking PR**.
4. Только после URL PR начинать реализацию. Не кодить на `main`. Не откладывать открытие PR «пока не будет готово» / «в конце хода».

Далее:

1. Один логический результат на PR; не смешивать schema + UI polish
2. Описание PR: что сделано, как проверить, отклонения от SPEC
3. Чеклист в шаблоне PR обязателен
4. Когда PR готов и не draft: `gh pr merge <N> --auto --squash --delete-branch` (если владелец включил auto-merge — см. `docs/GITHUB_AUTO_MERGE.md`)

## Локальный цикл

```bash
cp .env.example .env.local   # или demo-режим без ключей
npm install
npm run dev
npm run typecheck
npm run test
```

Без Supabase ключей работает **явный demo-адаптер** (single-user). Не выдавать его за многопользовательский продукт.

## Code style

- TypeScript `strict`, без `any` в domain/data
- Бизнес-логика только в `src/domain/`
- UI не дублирует формулы — вызывает engines
- Компоненты на русском копирайте; ключи/типы на английском
- Новые зависимости — только с записью в PR «зачем»

## Тесты

P0-сценарии из SPEC §11 обязательны для merge в domain. UI-изменения не должны ломать существующие unit-тесты engines.

## Agent Skills (Cursor) — общие для команды

Project skills лежат в репозитории (не в `~/.cursor/skills/`):

| Где | Что |
|---|---|
| `.agents/skills/` | React, Supabase, Postgres, design, shadcn, TDD/debug/verify |
| `.cursor/skills/find-docs/` | Context7: актуальная документация библиотек |
| `skills-lock.json` | Закреплённые версии skills |

Список: `npx skills list`. Обновление: `npx skills check` → `npx skills update -p -y`. Восстановление после клона: `npx skills experimental_install -a cursor -y`.

Context7 (CLI + skill, без MCP): один раз `npx ctx7@latest login` или `CONTEXT7_API_KEY` в локальном env (не коммитить). Правило: `.cursor/rules/context7.mdc`.

Важно: skill `shadcn` установлен для ориентира; в MVP UI — локальные Tailwind-аналоги (см. `docs/DEVIATIONS.md`). Skills — инструкции для агента, не замена `typecheck` / `test` / `build`.

## Конфликты и интеграция

- При конфликте в `types.ts` / migrations — стоп, созвон/чат с владельцем интеграции
- Миграции только аддитивные в одном направлении; не переписывать уже применённые файлы
- Имена: следующий `NNNN_name.sql`; схему на prod не менять через MCP/SQL Editor в обход git (см. `docs/DEPLOY.md`)
- Seed — только синтетика в `supabase/seed.sql`
