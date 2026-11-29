# Pickup I — Привязка пользователя к курсу (потоку)

**Ветка:** `cursor/pickup-cohort-enrollment-8903`  
**Статус:** свободно, пока draft и без assignee

## Взять в работу

Комментарий в PR: `Беру в работу @you` → assignee.

## Проблема

`ProgramCohort` (специальность + год поступления) уже есть и висит на `StudyGroup.cohortId`, но **пользователь не вступает в поток отдельно**: сразу join group. Нужен поток:

1. вступить в курс/поток;
2. уже исходя из потока выбирать / видеть доступные группы.

## Делать

1. Contract: таблица membership пользователя ↔ `program_cohorts` (RLS deny-by-default, owner-only writes через RPC)
2. RPC `join_cohort` / `leave_cohort` (или аналог) с `auth.uid()` внутри
3. UI: онбординг «мой поток» → список групп этого cohort → create/join group
4. Demo adapter + seed
5. Документировать отклонение/уточнение в `docs/DEVIATIONS.md` и при необходимости SPEC

## Не трогать

- Deadlines audience (pickup H) — можно оставить hook/API для будущего
- Grades / Planner engines

## Проверка

Два аккаунта: без membership в cohort не видят группы потока (кроме invite-flow — явно решить и задокументировать). `typecheck` / `test` / `build`.
