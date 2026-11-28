# Зона F — QA / Integration

**PR:** role-f · ветка `cursor/role-f-qa-898d`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

Пока PR draft и без assignee — зона свободна.

## Делать

- [ ] Playwright smoke: вход → группа → курс → оценки → план → dashboard (demo +, при ключах, Supabase)
- [ ] Ручной QA двумя аккаунтами: RLS (оценки/цели/capacity чужого пользователя не видны)
- [ ] Demo script из SPEC §14 (3 минуты) — зафиксировать шаги в `docs/DEMO_SCRIPT.md`
- [ ] Добить README: известные ограничения, ссылка на demo script, статус merge D/E
- [ ] Зелёные `npm run typecheck && npm run test && npm run build` на актуальном `main` + смерженных D/E

## Зона файлов

`e2e/`, `playwright.config.*`, правки `README.md` / `docs/DEMO_SCRIPT.md` / `docs/DEVIATIONS.md` по итогам QA.

Багфиксы в чужих feature-папках — только через отдельные маленькие PR или согласованный cherry-pick; не переписывать engines «заодно».

## Не трогать

- Новые product-фичи SHOULD (reviews, CSV) — только после MUST end-to-end
- `types.ts` / `repositories.ts` / migrations без отдельного contract-PR
- `service_role` и секреты в клиенте / README

## Зависимости

Ждать merge или стабильный preview веток D (#5) и E (#6) для полного e2e. Параллельно можно готовить каркас Playwright и чеклисты на demo-адаптере.

## Проверка

```bash
npm run typecheck && npm run test && npm run build
npm run test:e2e   # после появления smoke-тестов
```
