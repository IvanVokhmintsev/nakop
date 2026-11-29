# Pickup G — UI дедлайнов (CRUD)

**Ветка:** `cursor/pickup-deadlines-ui-8903`  
**Статус:** свободно, пока draft и без assignee

## Взять в работу

Комментарий в PR: `Беру в работу @you` → назначьте себя assignee.

## Контекст

Сущность `Deadline` + связь `AssessmentDeadlineLink` уже есть в domain/data (миграция `0008_separate_deadlines.sql`). UI добавления/редактирования слабый: редактор в основном синхронизирует primary-срок через `syncAssessmentPrimaryDueDate`.

## Делать

- [ ] UI создания/редактирования/удаления дедлайна у курса (title/description через `title` + `sourceNote`, дата, источник)
- [ ] Привязка дедлайна к элементу(ам) контроля (`primary` / `soft` / `info`)
- [ ] Показ дедлайнов в карточке курса / таблице assessments
- [ ] Demo + Supabase-адаптер через существующие методы репозитория
- [ ] Тесты на happy-path (create → link → plan due date)

## Не трогать (отдельные pickup)

- Audience дедлайна (user / group / cohort) — pickup H
- Вступление в поток (cohort) — pickup I
- Capacity / Priority Engine — не расширять

## Зона файлов

`src/features/courses/**`, при необходимости `src/features/grades/**` (только отображение срока), точечно `docs/DEVIATIONS.md` если UI-отклонение.

Контракты `types.ts` / migrations — **не менять** в этом PR, если хватает текущих полей. Нужен новый scope → остановиться и открыть contract-PR / передать в H.

## Проверка

```bash
npm run typecheck && npm run test && npm run build
```

Ручной сценарий: группа → курс → добавить дедлайн → связать с assessment → увидеть на `/today` и в курсе.
