# Priority Engine — оставшиеся P0 (SPEC §11)

Уже есть кейсы §8.4. Добавить:

- [ ] два обязательных не помещаются → предупреждение
- [ ] вес/цель/порог меняют level; стабильный порядок при равных данных
- [ ] unknown effort/deadline/capacity → needsClarification
- [ ] remainingMinutes=0 не даёт Infinity; graded не планируется
- [ ] ни одна минута после due_date; sum(day) ≤ capacity; sum(task)=remaining
