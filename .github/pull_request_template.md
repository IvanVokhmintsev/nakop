## Что сделано

-

## Зона ответственности

- [ ] Data / RLS / Auth
- [ ] Groups / Courses
- [ ] Grades / Grade Engine
- [ ] Planner / Priority Engine
- [ ] Dashboard / UX
- [ ] QA / Integration
- [ ] Docs / tooling

## Контракты

- [ ] Не менялись `src/domain/types.ts` / `src/data/repositories.ts`
- [ ] Менялись — описано ниже и согласовано с затронутыми ролями

## Проверка

- [ ] `npm run typecheck`
- [ ] `npm run test`
- [ ] `npm run build`
- [ ] Ручной сценарий (если UI): …

## Безопасность / данные

- [ ] Личные оценки не утекают в общий UI/API
- [ ] Нет `service_role` / секретов в клиенте
- [ ] Демо-данные помечены как синтетические

## Отклонения от SPEC

- Нет / см. `docs/DEVIATIONS.md`
