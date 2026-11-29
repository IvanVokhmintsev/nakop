# Автодеплой: Vercel + Supabase

Цель: push в `main` → фронт на Vercel, миграции в Supabase. Секреты только в дашбордах GitHub/Vercel/Supabase, не в git.

---

## 1. Vercel (фронтенд) — самый быстрый путь

### Один раз вручную

1. Откройте [vercel.com](https://vercel.com) → **Add New Project** → Import `IvanVokhmintsev/nakop`.
2. Framework Preset: **Vite**. Build: `npm run build`, Output: `dist`.
3. Environment Variables (Production + Preview):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | anon / publishable key |
| `VITE_FORCE_DEMO` | `false` |

4. Deploy. В репо уже есть `vercel.json` с SPA rewrite на `index.html`.

### Автоматика дальше

- Каждый push в `main` → Production.
- Каждый PR → Preview URL (удобно ревьюить зоны A–E).
- GitHub App Vercel сам ставит статусы на PR.

### Auth redirect в Supabase

Dashboard → Authentication → URL Configuration:

- Site URL: `https://<ваш-домен>.vercel.app`
- Redirect URLs: `https://<ваш-домен>.vercel.app/**` и `http://localhost:5173/**`

---

## 2. Supabase (БД / Auth) — авто-миграции из GitHub

Vercel **не** деплоит Postgres-схему. Миграции гоняет GitHub Action `.github/workflows/supabase-migrate.yml`.

### Один раз вручную

1. Создайте проект на [supabase.com](https://supabase.com).
2. Локально (роль A):

```bash
npx supabase login
npx supabase link --project-ref <PROJECT_REF>
# после готовых SQL в supabase/migrations/:
npx supabase db push
```

3. В GitHub → repo **Settings → Secrets and variables → Actions** добавьте:

| Secret | Откуда взять |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | [Account → Access Tokens](https://supabase.com/dashboard/account/tokens) |
| `SUPABASE_PROJECT_REF` | Settings → General → Reference ID |
| `SUPABASE_DB_PASSWORD` | пароль БД при создании проекта (Database settings) |

4. Включите Email Auth; для демо можно ослабить confirmations только на **отдельном** demo-проекте, не на проде с реальными данными.

### Автоматика дальше

- Push в `main`, если менялись `supabase/migrations/**` → Action `Supabase Migrate` → `supabase db push`.
- Можно запустить вручную: Actions → Supabase Migrate → Run workflow.

### Edge Function календаря дедлайнов

После миграции `0009_calendar_feed.sql` задеплойте публичный ICS-feed (календари не шлют JWT):

```bash
npx supabase functions deploy deadline-calendar-ics --project-ref <PROJECT_REF>
```

В `supabase/config.toml` для функции задано `verify_jwt = false`; доступ только по секретному `?token=`.

### Правила имён и истории (обязательно)

- Файлы только `NNNN_name.sql` (следующий свободный номер: `0007_…`). Версия в истории = префикс `NNNN`.
- Не переписывайте уже применённые migration-файлы.
- **Не** применяйте DDL через SQL Editor / MCP `apply_migration` «в обход» git: MCP пишет timestamp-версию (`20261128…`), а Action ждёт `000N` → `Remote migration versions not found`.
- Единственный путь на prod: файл в `supabase/migrations/` → PR → merge в `main` → Action.
- Если история уже разъехалась: выровнять remote под имена файлов (`supabase migration repair --status reverted <ts> --remote` / `--status applied 000N --remote`), не плодить вторые файлы с тем же номером.

---

## 3. Что не автоматизировать на MVP

| Не делать | Почему |
|---|---|
| Класть `service_role` в Vercel/Vite | обход RLS, утечка оценок |
| Один и тот же prod DB для всех экспериментов | лучше отдельный demo project |
| Авто-seed на prod | seed только вручную / на demo |
| Деплой с чужих веток в Production | только `main` |

---

## 4. Чеклист «готово»

- [ ] Vercel подключён к GitHub, env заданы
- [ ] Открывается Production URL, SPA-роуты не 404
- [ ] Supabase secrets в GitHub Actions
- [ ] Миграции применяются Action’ом после merge SQL
- [ ] Redirect URLs для Auth совпадают с Vercel
- [ ] Preview PR работает с теми же `VITE_*` (или отдельный demo project)

---

## 5. Роли в команде

- **A** владеет Supabase project + migration Action + seed.
- **E / интегратор** владеет Vercel project + env.
- Остальные пушат в свои PR → смотрят Preview; в prod не ходят напрямую.
