# Reviews / сложность предмета (pickup J)

**Ветка:** `cursor/pickup-course-difficulty-8903`  
**ADR:** `docs/pickup/course-difficulty/ADR.md`

## Сделано

- [x] ADR: отзывы группы, без магического балла и без кросс-группового агрегата
- [x] Domain `summarizeCourseReviews` + UC-05 пороги (0 / 1–2 / ≥3)
- [x] Миграция `0013_course_reviews.sql` + RLS
- [x] Repo API: `listCourseReviews` / `upsertCourseReview` / `deleteCourseReview`
- [x] UI на странице курса: сводка + свой отзыв
- [x] Синтетические демо-отзывы с пометкой «демо»

## Не трогать

- Grade Engine / нормализацию весов
- Priority capacity «заодно»
