# GitHub: auto-merge для команды / ИИ-агентов

Агентский `gh` в Cursor **не может** менять настройки репозитория (часто 403 на PATCH/protection).  
Включить protection и `delete_branch_on_merge` должен владелец (`IvanVokhmintsev`) один раз.

Текущее (проверено агентом): `allow_auto_merge: true`, `delete_branch_on_merge: false`.

## 1. Владелец — один раз

```bash
./scripts/enable-agent-automation.sh
```

Или вручную — те же команды внутри скрипта. Нужен ваш `gh auth login`, не токен агента.

Проверка:

```bash
gh api repos/IvanVokhmintsev/nakop --jq '{allow_auto_merge,delete_branch_on_merge}'
```

## 2. Автоматический цикл (после шага 1)

1. Агент пушит `cursor/<имя>-…`, открывает PR, когда готово снимает **draft**.
2. Job `CI / check` зелёный.
3. Workflow **Queue auto-merge** (`.github/workflows/queue-auto-merge.yml`) сам вызывает:

   `gh pr merge <N> --auto --squash --delete-branch`

4. GitHub мержит, когда выполнены required checks (и reviews, если включите).

Ограничения workflow:

- только ветки `cursor/*`;
- только **не**-draft и `open`;
- чужие/human ветки без префикса не трогает.

Fallback вручную (если Actions не сработал):

```bash
gh pr ready <N>
gh pr merge <N> --auto --squash --delete-branch
```

## 3. Три разработчика — без столкновений

| Кто | Берёт | Не трогает |
|---|---|---|
| Dev 1 (интегратор) | contracts / migrations / merge queue | чужие `features/*` |
| Dev 2 | одна зона (например Grades **или** Groups) | другую зону и engines чужой роли |
| Dev 3 | другая зона (Planner **или** Dashboard) | то же |

Правила:

- Один open PR на человека/агента в своей зоне.
- `types.ts` / `repositories.ts` / migrations — только отдельный PR от интегратора.
- Auto-merge только после `typecheck` + `test` + `build` (job `check`).
- Не ставить ready/auto-merge на чужой незавершённый draft.

См. `docs/WORKSTREAMS.md`, `CONTRIBUTING.md`.
