# Зона D — Planner / Priority Engine

**PR:** role-d · ветка `cursor/role-d-planner-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [ ] Добить P0 Vitest SPEC §11 для priority/scheduling (все кейсы)
- [ ] UI capacity на 7 дней (Europe/Moscow), неизвестная доступность ≠ 0
- [ ] План по дням, конфликты, backlog, «уточнить данные»
- [ ] Объяснения 1–3 фактора на карточке
- [ ] Только `priority-engine*`, `scheduling*`, `src/features/planner`

## Не трогать

Grade formulas, supabase, groups/courses editors.

## Проверка

`npm run typecheck && npm run test && npm run build`
