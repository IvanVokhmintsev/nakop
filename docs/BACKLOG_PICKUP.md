# Backlog для раздачи (идеи → claimable PR)

Источник идей: продукт-бэклог от интегратора (2026-11-29).  
Как брать: комментарий `Беру в работу @you` в draft PR → assignee. Чеклист — `ZONE.md` в ветке.

| # идея | Что нужно | Pickup | PR | Ветка | Заметки |
|---|---|---|---|---|---|
| 1 | UI добавления дедлайнов (связь с ЭК, описание) | **G** | #44 | `cursor/pickup-deadlines-ui-8903` | Модель уже есть (`Deadline` + links) |
| 1 | Audience дедлайна: user / group / cohort | **H** | #45 | `cursor/pickup-deadline-audience-8903` | Нужен contract + RLS |
| 1 | Сначала вступление в поток, потом группы | **I** | #46 | `cursor/pickup-cohort-enrollment-8903` | `ProgramCohort` есть, user membership нет |
| 2 | Оценка сложности предмета (начало года) | **J** | #47 | `cursor/pickup-course-difficulty-8903` | ADR + тонкий MVP (reviews); статистики нет |
| 3 | QA синхронизации календаря на реальном примере | **K** | #48 | `cursor/pickup-calendar-qa-8903` | После merge/deploy #39 |
| 4 | Нужен ли capacity/план времени в MVP? | **L** | #49 | `cursor/pickup-capacity-mvp-review-8903` | Решение B: минуты → SHOULD, движок сохранён |
| 5 | Презентация + демо-видео | **M** | #50 | `cursor/pickup-demo-presentation-8903` | Артефакты по ссылкам, не бинарники в git |

## Рекомендуемый порядок

1. **I** (поток) → затем **H** (audience=cohort осмыслен)
2. **G** можно параллельно с I (UI на текущей модели)
3. **K** после #39
4. **L** — быстрый docs/decision, влияет на scope Planner
5. **J** — SHOULD по SPEC; не блокирует MUST core
6. **M** — когда есть стабильный demo-сценарий

## Уже открытые смежные PR

| PR | Тема |
|---|---|
| #12 | [F] QA / Integration |
| #39 | webcal / ICS подписка календаря |
| #33 | fix auto-merge queue (draft) |
