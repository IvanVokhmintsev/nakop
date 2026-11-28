# Priority Engine — оставшиеся P0 (SPEC §11)

Уже есть кейсы §8.4. Добавить:

- [x] два обязательных не помещаются → предупреждение
- [x] вес/цель/порог меняют level; стабильный порядок при равных данных
- [x] unknown effort/deadline/capacity → needsClarification
- [x] remainingMinutes=0 не даёт Infinity; graded не планируется
- [x] ни одна минута после due_date; sum(day) ≤ capacity; sum(task)=remaining
