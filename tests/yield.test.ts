import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizedYieldScore } from '../packages/core/normalized-yield'
import type { Multiple } from '../packages/core/industry-value'
test('正常化盈利收益率使用过去36个完整月，排除当月、未来、重复月份', () => {
  const a: Multiple[] = Array.from({ length: 36 }, (_, i) => [
    new Date(Date.UTC(2022, i, 20)).toISOString().slice(0, 10),
    10,
    2,
    3,
    4,
  ])
  const day = '2025-01-31'
  const s = normalizedYieldScore(70, 2, a, day)
  assert.equal(s?.n, 36)
  assert.equal(s?.roe, 0.2)
  assert.equal(s?.score, 68.125)
  assert.deepEqual(
    normalizedYieldScore(70, 2, [...a, ...a, [day, 1, 900, 1, 1], ['2026-12-31', 1, 200, 1, 1]], day),
    s,
  )
  assert.equal(normalizedYieldScore(70, 2, a.slice(0, 35), day), null)
  assert.equal(normalizedYieldScore(70, 2, a.slice(-17), day), null)
  assert.equal(normalizedYieldScore(70, -1, a, day), null)
})
