# Быстрый старт для участников команды

Цель этого документа — дать возможность **сразу разойтись по зонам**, не дожидаясь полной готовности UI.

## Уже зафиксировано в репозитории

| Артефакт | Зачем |
|---|---|
| `SPEC.md` | Источник требований MUST/SHOULD/LATER |
| `AGENTS.md` | Неизменяемые инварианты продукта |
| `CONTRIBUTING.md` | Ветки, PR, роли, стиль |
| `docs/DEVIATIONS.md` | Сознательные отклонения |
| `.cursor/rules/*` | Правила для Cursor-агентов |
| `src/domain/types.ts` | Общие типы |
| `src/data/repositories.ts` | Контракт доступа к данным |
| `.github/pull_request_template.md` + CI | Единый чеклист и проверки |

## Как работать параллельно

1. Склонировать репозиторий, `npm install`.
2. Без Supabase — demo-режим (см. README); не ломать контракты ради локальных хаков.
3. Не менять `types.ts` / `repositories.ts` / migrations в feature-PR без отдельного согласования.
4. Порядок доменов из SPEC §13 сохраняется для интеграции, но **реализация внутри своей папки** может идти параллельно на моках/фикстурах.
5. Перед PR: `npm run typecheck && npm run test && npm run build`.
6. Для команды из 3: `docs/WORKSTREAMS.md` → секция «Команда из 3». Auto-merge включает владелец: `docs/GITHUB_AUTO_MERGE.md`.

## Рекомендуемые Skills (локально у каждого)

```bash
npx skills add vercel-labs/agent-skills --skill vercel-react-best-practices -a cursor
npx skills add supabase/agent-skills --skill supabase-postgres-best-practices -a cursor
npx skills add shadcn/ui --skill shadcn -a cursor
npx skills add anthropics/skills --skill frontend-design -a cursor
npx skills add vercel-labs/agent-skills --skill web-design-guidelines -a cursor
```

MCP: скопировать `.cursor/mcp.json.example` → `.cursor/mcp.json` и подставить свой `project_ref`.
