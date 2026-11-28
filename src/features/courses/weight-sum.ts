/** weightBps: 1000 = 10%. Full course weight is exactly 10000. */
export const FULL_WEIGHT_BPS = 10000

export function sumWeightBps(items: Array<{ weightBps: number }>): number {
  return items.reduce((sum, item) => sum + item.weightBps, 0)
}

export function formatWeightPercent(weightBps: number): string {
  const percent = weightBps / 100
  return Number.isInteger(percent) ? `${percent}%` : `${percent.toFixed(2)}%`
}

export type WeightSumStatus = 'complete' | 'incomplete' | 'empty'

export function weightSumStatus(totalBps: number): WeightSumStatus {
  if (totalBps === 0) return 'empty'
  if (totalBps === FULL_WEIGHT_BPS) return 'complete'
  return 'incomplete'
}

export function weightSumMessage(totalBps: number): string {
  const status = weightSumStatus(totalBps)
  const shown = formatWeightPercent(totalBps)
  if (status === 'empty') {
    return 'Элементы контроля ещё не добавлены — прогноз оценки недоступен.'
  }
  if (status === 'complete') {
    return `Сумма весов ${shown} (10000 bps) — формула полная.`
  }
  const delta = FULL_WEIGHT_BPS - totalBps
  const deltaLabel = formatWeightPercent(Math.abs(delta))
  if (delta > 0) {
    return `Сумма весов ${shown}. Не хватает ${deltaLabel} до 100% — прогноз оценки заблокирован.`
  }
  return `Сумма весов ${shown}. Превышение на ${deltaLabel} — прогноз оценки заблокирован.`
}
