# Grade Engine — покрытие P0 (SPEC §11)

Базовые и граничные сценарии проверяются в `grade-engine.test.ts`.

- [x] вес 0, сумма 110%, недопустимый балл
- [x] remainingWeight=0: цель достигнута / недостижима
- [x] submitted ≠ graded; overdue ≠ missed
- [x] requiredScore при неполном сценарии → average/range, не выдуманная точность
- [x] pass_secured / at_risk / uncertain границы
