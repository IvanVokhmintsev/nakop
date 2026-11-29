# ADSS — Academic Decision Support System

Система поддержки академических решений для студентов: связывает **правила оценивания**, **дедлайны**, **текущие оценки** и **цели**. Ближайший срок и риск видны без ввода часов. Поминутный план на неделю — необязательное дополнение.

Это не таск-менеджер и не «ещё один калькулятор оценок».

Полное ТЗ: [`SPEC.md`](./SPEC.md) (копия в [`docs/SPEC.md`](./docs/SPEC.md)).

## Для команды — с чего начать

1. Прочитать [`AGENTS.md`](./AGENTS.md) и [`CONTRIBUTING.md`](./CONTRIBUTING.md).
2. Согласовать контракты перед параллельной работой:
   - `src/domain/types.ts`
   - `src/data/repositories.ts` (интерфейс репозитория)
   - `supabase/migrations/*`
3. Взять зону (см. CONTRIBUTING): ветка → сразу tracking PR → только потом код (`.cursor/rules/pr-first.mdc`). Не кодить на `main`.
4. Любые отклонения от SPEC — в [`docs/DEVIATIONS.md`](./docs/DEVIATIONS.md).

### Роли спринта

| Роль | Зона |
|---|---|
| A | Supabase / RLS / Auth / deploy |
| B | Groups / Courses |
| C | Grade Engine / личные оценки |
| D | Priority Engine / Planner |
| E | Dashboard / UX / гипотеза |

## Стек

React + Vite + TypeScript (strict) · Tailwind CSS v4 · React Router · TanStack Query · React Hook Form + Zod · date-fns · Recharts · Supabase · Vitest · Playwright · Vercel

## Быстрый старт

```bash
npm install
cp .env.example .env.local
npm run dev
```

### Переменные окружения

| Переменная | Назначение |
|---|---|
| `VITE_SUPABASE_URL` | URL проекта Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | anon / publishable key (не service_role) |
| `VITE_FORCE_DEMO` | `true` — принудительный local demo adapter |

Без входа/регистрации действия недоступны. Если ключи Supabase не заданы, включается **локальный демо-режим** с регистрацией в браузере (данные не синхронизируются между устройствами).

### Команды

```bash
npm run typecheck
npm run test
npm run build
npm run dev
```

### Supabase

1. Создать проект, включить Email Auth.
2. Применить SQL из `supabase/migrations/` по порядку.
3. Задеплоить Edge Function подписки на календарь:
   `npx supabase functions deploy deadline-calendar-ics`
   (`verify_jwt = false` — календари ходят без JWT, секрет в `?token=`).
4. При необходимости загрузить `supabase/seed.sql` (синтетический стенд «Бизнес-информатика, 4 курс», набор 2023; веса и сроки условные).
5. Прописать URL и publishable key в `.env.local`.

### Импорт формулы с публичной карточки HSE

Публичные страницы вида `https://www.hse.ru/ba/bi/courses/<id>.html` содержат элементы контроля и линейную формулу. В UI группы (owner/editor) есть блок «Импорт с карточки HSE» (вставка HTML). Превью из CLI:

```bash
npm run parse:hse -- https://www.hse.ru/ba/bi/courses/1163603025.html
npm run parse:hse -- --index https://www.hse.ru/ba/bi/courses/
```

Нелинейные формулы и символьные `H_i`/`Q_i` помечаются как `grading_supported=false`. Дедлайны на карточках обычно отсутствуют — их нужно добавить вручную.

## Структура

```text
src/
  domain/          # Grade Engine, Priority Engine — чистые функции + тесты
  data/            # typed repositories (Supabase / demo)
  features/        # auth, groups, courses, grades, planner, reviews
  pages/ components/ app/ lib/
supabase/migrations/ seed.sql
.agents/skills/    # общие Cursor Agent Skills команды
.cursor/rules/     # правила для Cursor-агентов команды
.cursor/skills/    # Context7 find-docs
docs/              # SPEC, отклонения
```

Agent Skills и Context7: см. [`CONTRIBUTING.md`](./CONTRIBUTING.md) (§ Agent Skills).

## Инварианты (кратко)

- Пустая оценка ≠ 0.
- Неподдерживаемая формула → без «фейкового» итога.
- Веса не нормализуются молча (нужно ровно 10000 bps).
- Личные оценки/цели/время — только владельцу (RLS).
- `service_role` никогда не в клиенте.

## Деплой (Vercel + Supabase)

Пошагово: [`docs/DEPLOY.md`](./docs/DEPLOY.md).

Кратко:
1. **Vercel** — Import GitHub-репо, env `VITE_SUPABASE_*`, push в `main` = production, PR = preview. Нужен `vercel.json` (уже в репо).
2. **Supabase** — миграции через GitHub Action `Supabase Migrate` + secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`.

Никогда не кладите `service_role` в Vercel.

## Статус реализации

См. workstream-PR `#2`–`#6` и `docs/DEVIATIONS.md`. Core flow: группа → курсы → оценки → план → dashboard.

## Лицензия

Проект распространяется под [GNU General Public License v3.0](./LICENSE) (`GPL-3.0-only`).
Copyright (c) 2026 Ivan.
