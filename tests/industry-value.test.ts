import test from 'node:test'
import assert from 'node:assert/strict'
import {
  sectors,
  industryValue,
  industryOf,
  earningsSupport,
  type IndustrySnapshot,
  type Multiple,
  type BankReport,
} from '../packages/core/industry-value'
const date = '2026-11-20'
const history: Multiple[] = Array.from({ length: 36 }, (_, i) => [
  new Date(Date.UTC(2026, 9 - i, 25)).toISOString().slice(0, 10),
  10,
  1,
  5,
  2,
])
const base: IndustrySnapshot = {
  code: '600000',
  sector: '白酒Ⅱ',
  date,
  close: 10,
  current: [date, 10, 1, 5, 2],
  history,
}
const rating = (p: Partial<IndustrySnapshot>) => industryValue({ ...base, ...p }, date)
const bank: BankReport[] = [
  ['2025-06-30', '2025-08-30', '2026-08-30', 1.3, 200, 12, 1.6],
  ['2026-06-30', '2026-08-30', '2026-08-30', 1.2, 220, 12.2, 1.6],
]
test('所有行业权重为100，各细行业路由唯一', () => {
  assert.equal(sectors.length, 32)
  const codes = new Set()
  for (const [name, w, sub] of sectors) {
    assert.equal(
      w.reduce((a, b) => a + b, 0),
      100,
    )
    for (const s of sub.split(' ')) {
      assert.ok(!codes.has(s))
      codes.add(s)
      assert.equal(industryOf(s), name)
    }
    assert.equal(rating({ sector: name }).score, 50)
  }
})
test('同一倍数变化对各行业影响不同，正确区分PS与PCF', () => {
  const current: Multiple = [date, 20, 1, 5, 2]
  assert.equal(rating({ sector: '钢铁', current }).score, 50)
  assert.ok(rating({ sector: '银行', current }).score! > rating({ current }).score!)
  assert.equal(rating({ current }).score, Math.round(10000 / (1 + 2 ** 2.2)) / 100)
  const a = rating({ current: [date, 10, 1, 10, 2] })
  assert.equal(a.parts.find((x) => x.metric === 'PCF')!.ratio, 2)
  assert.equal(a.parts.find((x) => x.metric === 'PS')!.ratio, 1)
})
test('未知行业、错误时间和不足样本不评级', () => {
  for (const p of [
    { sector: '未知' },
    { date: '2026-11-21' },
    { riskWarning: true },
    { quoteOnly: true },
    { fallback: true },
    { history: history.slice(0, 23) },
    { history: history.slice(1) },
    { history: [history[0], ...history] },
  ])
    assert.equal(rating(p).score, null)
  assert.equal(rating({ current: [date, -10, 1, 5, 2] }).score, null)
  assert.equal(rating({ sector: '钢铁', current: [date, -10, 1, 5, 2] }).tag, '盈利待核')
})
test('个人数据、未来数据及本月数据不影响统一评分', () => {
  const x = { ...base, preferences: { p: 1 }, holding: true }
  assert.deepEqual(
    industryValue(x, date),
    rating({ history: [...history, [date, 200, 2, 100, 200], ['2026-12-01', 1, 1, 1, 1]] }),
  )
})
test('银行修订日在当日或未来必须排除', () => {
  const sector = '银行Ⅱ'
  const r = rating({ sector, bank })
  assert.equal(r.bank?.adjustmentPct, 2.3)
  assert.ok(r.score! > 50)
  for (const d of [date, '2026-12-31']) {
    const b = structuredClone(bank)
    b[0][2] = d
    assert.equal(rating({ sector, bank: b }).bank, null)
  }
  assert.ok(earningsSupport({ ...base, sector, bank }, date)?.score)
})
test('变动方向一致时评级单调，分歧时不出极端标签', () => {
  let prev = 101
  for (let n = 1; n <= 200; n++) {
    const p = n / 100
    const s = rating({ current: [date, 10 * p, p, 5 * p, 2 * p], close: 10 * p })
    assert.ok(s.score !== null && s.score <= prev)
    prev = s.score
  }
  assert.equal(rating({ current: [date, 20, 2, 10, 4] }).tag, '严重偏高')
  assert.equal(rating({ current: [date, 20, 1, 2, 4] }).tag, '倍数分歧')
})
test('缺次要倍数时重新归一并限制标签', () => {
  const r = rating({ current: [date, 5, 1, null, 1] })
  assert.equal(r.status, 'limited')
  assert.equal(r.tag, '相对偏低')
  assert.equal(
    r.parts.reduce((s, p) => s + p.weight, 0),
    100,
  )
})
