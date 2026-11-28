# GitHub: auto-merge для команды / ИИ-агентов

Агентский `gh` в Cursor **не может** менять настройки репозитория (только чтение).  
Включить auto-merge должен владелец (`IvanVokhmintsev`) один раз локально.

Сейчас: `allow_auto_merge: false`.

## 1. Владелец — один раз в терминале

Авторизуйтесь своим аккаунтом (`gh auth login`), не токеном агента:

```bash
# Включить auto-merge + удалять ветку после merge
gh api -X PATCH repos/IvanVokhmintsev/nakop \
  -f allow_auto_merge=true \
  -F delete_branch_on_merge=true \
  -F allow_squash_merge=true \
  -F allow_merge_commit=false \
  -F allow_rebase_merge=false

# Правила на main: только через PR + обязательный CI job "check"
gh api -X PUT repos/IvanVokhmintsev/nakop/branches/main/protection \
  -H "Accept: application/vnd.github+json" \
  --input - <<'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": ["check"]
  },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "required_conversation_resolution": true
}
EOF
```

Проверка:

```bash
gh api repos/IvanVokhmintsev/nakop --jq '{allow_auto_merge,delete_branch_on_merge}'
```

## 2. Как работает цикл с агентами

1. Агент пушит ветку `cursor/<имя>-…` и открывает PR (**не draft**, когда готово к merge).
2. После зелёного CI включает queue:

```bash
gh pr merge <N> --auto --squash --delete-branch
```

3. GitHub сам смержит, когда пройдёт check `CI / check` (и reviews, если включите).

Draft PR auto-merge не возьмёт — сначала `gh pr ready <N>`.

## 3. Три разработчика — без столкновений

| Кто | Берёт | Не трогает |
|---|---|---|
| Dev 1 (интегратор) | contracts / migrations / merge queue | чужие `features/*` |
| Dev 2 | одна зона (например Grades **или** Groups) | другую зону и engines чужой роли |
| Dev 3 | другая зона (Planner **или** Dashboard) | то же |

Правила:

- Один open PR на человека/агента в своей зоне.
- `types.ts` / `repositories.ts` / migrations — только отдельный PR от интегратора.
- Auto-merge только после `typecheck` + `test` + `build` (это и есть job `check`).
- Не включать auto-merge на чужой PR.

См. `docs/WORKSTREAMS.md`, `CONTRIBUTING.md`.
