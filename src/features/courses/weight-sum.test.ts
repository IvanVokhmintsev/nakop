import { describe, expect, it } from 'vitest'
import {
  formatWeightPercent,
  FULL_WEIGHT_BPS,
  sumWeightBps,
  weightSumMessage,
  weightSumStatus,
} from './weight-sum'

describe('weight-sum', () => {
  it('sums weightBps without renormalizing', () => {
    expect(sumWeightBps([{ weightBps: 3000 }, { weightBps: 3000 }, { weightBps: 4000 }])).toBe(
      FULL_WEIGHT_BPS,
    )
    expect(sumWeightBps([{ weightBps: 9000 }])).toBe(9000)
  })

  it('formats percents from bps', () => {
    expect(formatWeightPercent(1000)).toBe('10%')
    expect(formatWeightPercent(1250)).toBe('12.50%')
  })

  it('blocks forecast messaging when sum ≠ 10000', () => {
    expect(weightSumStatus(0)).toBe('empty')
    expect(weightSumStatus(9000)).toBe('incomplete')
    expect(weightSumStatus(FULL_WEIGHT_BPS)).toBe('complete')
    expect(weightSumMessage(9000)).toMatch(/Не хватает 10%/)
    expect(weightSumMessage(11000)).toMatch(/Превышение на 10%/)
    expect(weightSumMessage(FULL_WEIGHT_BPS)).toMatch(/формула полная/)
  })
})
