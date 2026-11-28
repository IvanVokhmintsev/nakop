import type { GradeSummary, PassStatus, TargetStatus } from '@/domain/types'

const passText: Record<PassStatus, string> = {
  confirmed_failure: 'Условия прохождения не выполнены в текущей попытке',
  at_risk: 'Есть риск по сценарию', pass_secured: 'Условия прохождения выполнены',
  uncertain: 'Прохождение пока не определено', unknown: 'Недостаточно данных',
}
const targetText: Record<TargetStatus, string> = {
  reached_by_known: 'Целевой взвешенный балл уже набран', feasible: 'Целевой балл достижим',
  impossible: 'Целевой балл недостижим', unknown: 'Цель не задана',
}
function format(value: number | null) {
  return value === null ? '—' : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}

export function GradeSummaryPanel({ summary }: { summary: GradeSummary }) {
  return <section aria-label="Расчёт по курсу" className="space-y-2 rounded-lg bg-slate-50 p-4">
    <h3 className="font-semibold">Расчёт по курсу</h3>
    {summary.valid && <>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>Набранный вклад</dt><dd>{format(summary.knownContribution)}</dd></div>
        <div><dt>Диапазон взвешенного итога</dt><dd>{format(summary.minPossible)} – {format(summary.maxPossible)}</dd></div>
        <div><dt>Средний балл для цели по оставшимся работам</dt>
          <dd>{format(summary.requiredAverageForTarget === null ? null : Math.max(0, summary.requiredAverageForTarget))}</dd></div>
        <div><dt>Итог по сценарию</dt><dd>{format(summary.scenarioGrade)}</dd></div>
      </dl>
      <p>{targetText[summary.targetStatus]}. {passText[summary.passStatus]}.</p>
    </>}
    {[...summary.warnings, ...summary.blockingIssues].map((message, i) =>
      <p key={i} className="text-sm">{message}</p>)}
  </section>
}
