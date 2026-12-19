import assert from 'node:assert/strict'
import test from 'node:test'
import { rateStock, type StockInput } from '../packages/core/valuation'

// 完全虚构的测试固件。每股收益 1 元、每股净资产 10 元，基准 PB=1，历史 PE=10。
const date = '2026-11-20'
const reports = ['2026-09-30', '2025-12-31', '2024-12-31'].map((d, i) => ({
  date: d,
  notice: ['2026-10-30', '2026-03-30', '2025-03-30'][i],
  profit: 100,
  roe: i ? 10 : 7.5,
  cash: 1.1,
  eps: 1,
  growth: 5,
  sales: 4,
}))
const months = Array.from(
  { length: 36 },
  (_, i) => [new Date(Date.UTC(2026, 9 - i, 25)).toISOString().slice(0, 10), 10] as const,
)
const stock = (price = 10): StockInput => ({
  code: '600000',
  name: '测试样本',
  group: '个股',
  sector: '银行Ⅱ',
  date,
  peDate: date,
  pe: price,
  pb: price / 10,
  close: price,
  quote: { date, time: '15:01', close: price },
  pes: months,
  reports,
})
const rate = (p: number) => rateStock(stock(p), date)
const check = (patch: Partial<StockInput>) => rateStock({ ...stock(), ...patch }, date)
test('基准可手算，银行不依赖工业企业现金流或季度年化', () => {
  const r = check({ reports: reports.map((f) => ({ ...f, cash: null, eps: null })) })
  assert.equal(r.score, 50)
  assert.equal(r.fundamental?.multiples.base, 1)
  assert.equal(r.fundamental?.roePct, 10)
  assert.equal(r.history?.pePercentile, 50)
  assert.deepEqual(r.reference, { low: 9.13, base: 10, high: 11.18 })
})
test('连续五档与临界值', () => {
  for (const [p, t] of [
    [7, '显著低估'],
    [7.01, '偏低'],
    [9, '偏低'],
    [9.01, '合理'],
    [10.99, '合理'],
    [11, '偏高'],
    [13.99, '偏高'],
    [14, '严重高估'],
  ] as const)
    assert.equal(rate(p).tag, t)
  assert.equal(rate(8).score, 70.9)
  assert.equal(rate(8).premiumPct, -20)
})
test('每股收益与净资产不变时，价格升高分数不能升高', () => {
  let prev = 100
  for (let i = 1; i <= 300; i++) {
    const r = rate(i / 10)
    assert.ok(r.score !== null && r.score >= 0 && r.score <= prev)
    assert.equal(r.reference?.base, 10)
    prev = r.score
  }
  assert.equal(rate(5).score! + rate(20).score!, 100)
})
test('除权后价格和每股口径等比缩放，估值分不变', () => {
  const x = check({ close: 5, quote: { ...stock().quote!, close: 5 } })
  assert.equal(x.score, rate(10).score)
  assert.equal(x.reference?.base, 5)
})
test('高估的幅度和两种方法的一致性共同决定极端标签', () => {
  const x = check({ pe: 10, pb: 1.98 })
  assert.equal(x.tag, '偏高')
  assert.ok(x.premiumPct! >= 40)
  assert.ok(x.warnings.length > 0)
})
test('两法冲突，保留两个分项，不能当作50分', () => {
  const v = check({ pe: 12, pb: 0.8 })
  assert.equal(v.status, 'conflict')
  assert.equal(v.score, null)
  assert.equal(v.reference, null)
  assert.ok(v.history!.score < 50 && v.fundamental!.score > 50)
  assert.equal(check({ pb: 2.1 }).status, 'conflict')
})
test('估值日之前已公告的数据，输入顺序不影响结果', () => {
  const later = { ...reports[0], notice: date, profit: -1 }
  assert.deepEqual(
    check({ pes: [...months].reverse(), reports: [later, ...reports].reverse() }),
    rate(10),
  )
  assert.deepEqual(check({ reports: [{ ...later, notice: '2026-11-21' }, ...reports] }), rate(10))
  assert.equal(check({ reports: [{ ...later, notice: '2026-11-19' }, ...reports] }).score, null)
})
test('历史去掉未来与估值当月，月内只保留最后一条', () => {
  assert.deepEqual(
    check({ pes: [['2026-11-01', 999], ['2026-12-01', 1], ['2026-10-01', 2], ...months] }),
    rate(10),
  )
  assert.equal(check({ pes: [...months, months[0]] }).score, null)
  assert.equal(check({ pes: months.slice(0, 23) }).score, null)
  assert.equal(check({ pes: months.slice(0, 24) }).score, 50)
  assert.equal(check({ pes: months.map(([d, p], i) => [d, i > 27 ? null : p]) }).score, null)
})
test('财报过期、年报中断或季度亏损不产生估值结论', () => {
  for (const r of [
    [],
    reports.slice(1),
    reports.slice(0, 2),
    [{ ...reports[0], profit: 0 }, ...reports.slice(1)],
    [{ ...reports[0], growth: 200 }, ...reports.slice(1)],
    [reports[0], reports[1], { ...reports[2], date: '2023-12-31' }],
  ])
    assert.equal(check({ reports: r }).score, null)
})
test('存在更晚报告但缺失公告日，不能静默沿用旧报告', () => {
  const older = { ...reports[0], date: '2026-06-30', notice: '2026-08-22' }
  assert.equal(check({ reports: [older, ...reports.slice(1)] }).status, 'rated')
  const v = check({ reports: [{ ...reports[0], notice: '' }, older, ...reports.slice(1)] })
  assert.equal(v.score, null)
  assert.match(v.missing[0], /公告日/)
})
test('银行缺 PB、无效 PE、时点错配与快照降级均不评级', () => {
  for (const patch of [
    { pe: -1 },
    { pe: NaN },
    { pe: Infinity },
    { pb: 0 },
    { quote: null },
    { fallback: true },
    { quoteOnly: true },
    { peDate: '2025-11-20' },
    { pbDate: '2026-02-30' },
    { quote: { ...stock().quote!, time: '14:59' } },
    { quote: { ...stock().quote!, code: '600001' } },
    { quote: { ...stock().quote!, close: 9 } },
  ]) {
    const v = check(patch)
    assert.equal(v.status, 'unavailable')
    assert.equal(v.score, null)
    assert.ok(v.missing.length > 0)
  }
  assert.equal(rateStock(stock(), '2026-11-21').score, null)
})
test('指数、风险警示、强周期及特殊行业隔离', () => {
  for (const patch of [
    { group: '宽基' },
    { sector: '煤炭开采' },
    { sector: '保险' },
    { name: '*ST样本' },
    { fund: true },
  ])
    assert.equal(check(patch).status, 'unsupported')
})
test('普通公司按两阶段估值，现金流有单独门槛', () => {
  const v = check({ sector: '食品饮料', pb: 0 })
  assert.equal(v.fundamental?.method, 'twoStagePE')
  assert.equal(v.fundamental?.growthPct, 4)
  assert.equal(v.fundamental?.cashConversion, 1.1)
  // 独立闭式核算。第一阶段 payout=60%，终值阶段 payout=75%。
  const x5 = (1.04 / 1.1) ** 5
  const expected = ((1.04 * 0.6) / (0.1 - 0.04)) * (1 - x5) + ((1.025 * 0.75) / (0.1 - 0.025)) * x5
  assert.equal(v.fundamental?.multiples.base, Number(expected.toFixed(2)))
  assert.equal(
    check({ sector: '食品饮料', reports: reports.map((f) => ({ ...f, cash: 0.1 })) }).score,
    null,
  )
})
test('个人偏好、自选池和持仓不改变公共结果，函数不写入原始对象', () => {
  const a = { ...stock(8), holding: true, points: 100, rank: 1, pref: { pe: 0 }, peers: [1, 2, 3] }
  const before = JSON.stringify(a),
    v = rateStock(a, date),
    copy = structuredClone(v)
  assert.deepEqual(v, rate(8))
  assert.deepEqual(v, copy)
  assert.equal(JSON.stringify(a), before)
})
