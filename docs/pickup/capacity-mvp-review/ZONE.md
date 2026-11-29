# Pickup L — Нужен ли planning/capacity в MVP?

**Ветка:** `cursor/pickup-capacity-mvp-review-8903`  
**Статус:** решение принято, вариант B

## Вопрос

Оценить реальную необходимость планирования времени (`study_capacity`, EDF, feasible plan). Гипотеза заказчика: избыточно для MVP.

## Итог

См. `DECISION.md`. Capacity и EDF переведены в SHOULD. Дашборд группы ведёт к ближайшему дедлайну. Движок, тесты и экран «План» сохранены.

## Не трогать

- Реализацию Grade Engine
- Массовое удаление `src/domain/priority-engine*`
