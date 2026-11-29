# Pickup H — Audience дедлайна (user / group / cohort)

**Ветка:** `cursor/pickup-deadline-audience-8903`  
**Статус:** свободно, пока draft и без assignee

## Взять в работу

Комментарий в PR: `Беру в работу @you` → assignee.

## Продуктовая постановка

Дедлайн может быть виден/привязан к:

1. конкретному пользователю;
2. всей учебной группе;
3. всему курсу/потоку (`ProgramCohort` = специальность + год поступления).

Сейчас `Deadline` всегда `courseId` (дисциплина внутри группы) — audience нет.

## Делать (порядок)

1. **Contract-PR сначала** (или этот PR, если вы интегратор): типы + миграция + RLS
   - модель audience: например `scope_kind = user|group|cohort` + nullable FK
   - политики: личный дедлайн видит только владелец; group — members; cohort — members потока (см. pickup I)
2. Методы репозитория + demo adapter
3. UI выбора audience при создании дедлайна (зависит от pickup G UI или минимальная форма здесь)
4. Фильтрация календаря `/today` и ICS-feed по audience

## Зависимости

- Желательно после/параллельно с pickup I (membership в cohort), иначе scope=cohort нечем авторизовать.
- Не ломать существующие course-deadlines без миграции данных.

## Не трогать

- Алгоритм Priority Engine
- Формулы Grade Engine

## Проверка

`typecheck` / `test` / `build` + RLS: чужой personal deadline не читается; group/cohort видны только участникам.
