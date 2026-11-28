# Зона C — Grades / Grade Engine

**PR:** role-c · ветка `cursor/role-c-grades-0cf0`

## Взять в работу

Исполнитель: @fffninteen (PR #4).

## Делать

- [x] Добить P0 Vitest из SPEC §11 для `grade-engine` (все кейсы)
- [x] UI: цель курса, статусы, actual/expected, null ≠ 0
- [x] Панель GradeSummary (диапазон, required average, blocking, scenario)
- [x] Кнопка «подставить 7 во все неизвестные» с явной подписью сценария
- [x] Код только в `src/domain/grade-engine*`, `validation*`, `src/features/grades`

## Не трогать

Planner/priority, supabase migrations, groups/courses structure editor.

## Проверка

`npm run typecheck && npm run test && npm run build`

## Проверка в браузере

Запустите `npm run dev` и откройте `/src/features/grades/demo.html`. На условном курсе задайте цель 7, выставьте контрольной статус «Оценено» и балл 8. Диапазон станет 2,4–9,4. Включите сценарий с семёрками: итог 7,3. После перезагрузки сохраняются цель и фактический балл, пробный сценарий выключается.

## Подключение на странице дисциплины

Экспорт `CourseGrades` из `@/features/grades` принимает стабильный экземпляр `repository: AdssRepository`, идентификатор вошедшего пользователя `userId` и выбранный `course: Course`. Компонент сам загружает общие работы и личные оценки. Через необязательный `onSaved` страница может обновить данные планировщика и dashboard после сохранения. Общий маршрут курса подключает зона E.
