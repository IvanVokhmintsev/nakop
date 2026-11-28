# Зона D — Planner / Priority Engine

**PR:** role-d · ветка `cursor/role-d-planner-0cf0`

## Взять в работу

Комментарий в PR: `Беру в работу @you`

## Делать

- [x] Добить P0 Vitest SPEC §11 для priority/scheduling (все кейсы)
- [x] UI capacity на 7 дней (Europe/Moscow), неизвестная доступность ≠ 0
- [x] План по дням, конфликты, backlog, «уточнить данные»
- [x] Объяснения 1–3 фактора на карточке
- [x] Только `priority-engine*`, `scheduling*`, `src/features/planner`

## Не трогать

Grade formulas, supabase, groups/courses editors.

## Проверка

`npm run typecheck && npm run test && npm run build`

## Подключение к маршруту

Для маршрута `/g/:groupId/planner` используйте `Planner` из `src/features/planner`.
Передайте стабильный экземпляр `AdssRepository`, ID пользователя из `AuthGate` и ID выбранной группы.

```tsx
<Planner repo={repo} userId={identity.userId} groupId={groupId} />
```

Для дашборда вызовите `loadPlannerData(repo, userId, groupId, today)` и передайте
результат в `buildStudyPlan({ ...data, today })`. Для даты по Москве используйте
`moscowDateString()` из `src/domain/scheduling.ts`.

Пустое поле означает, что доступность ещё не указана. Для дня без свободного времени сохраните 0.
Правки применяются отдельно для каждого дня. При неполном календаре план использует заполненные дни.
