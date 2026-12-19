import { test } from 'node:test'
import assert from 'node:assert/strict'
import { monthly, move, policy, position, type GoldData } from '../packages/core/gold'
import { compareGold } from '../packages/core/gold-comparison'
import { parseBars } from '../packages/market/gold'
import { indices, parseMembers } from '../packages/market/members'
import { initialBooks, initialGold } from '../packages/market/reference'
import { supplemental } from '../packages/market/extension'
import { simulate } from '../packages/core/backtest'
import type { Point, ReturnRow } from '../packages/core/types'
import sample from '../packages/market/data/history.json'
import { technical, wilderRSI } from '../packages/core/indicators'

test('政策方向取目标区间上下限，不从有效利率涨跌推断', () => {
  const base = { date: '2026-12-09', low: 4, high: 4.25, eff: 4.11 }
  const t = Date.parse('2026-12-15')
  for (const [n, label] of [
    [0.25, '加息'],
    [0, '维持不变'],
    [-0.5, '降息'],
  ] as const) {
    const result = policy([base, { date: '2026-12-10', low: 4 + n, high: 4.25 + n, eff: 4.1 }], t)
    assert.equal(result.label, label)
    assert.equal(result.change, n * 100)
    assert.equal(result.next, '2027-01-27')
  }
  assert.equal(policy([base], t).change, null)
  assert.equal(policy([base, { ...base, date: '2026-12-10', low: 3.75 }], t).change, null)
  assert.equal(policy([base, { ...base, date: '2026-12-15' }], t).change, null)
  assert.equal(policy([base], Date.parse('2027-01-28')).recent, false)
})

test('按收盘时间分割日线，拒绝夜盘未来日期、重复日和错误标的', () => {
  const rows = Array.from(
    { length: 300 },
    (_, i) =>
      new Date(Date.UTC(2026, 11, 18) - (299 - i) * 86400000).toISOString().slice(0, 10) + ',1,2',
  )
  const raw = (code = 'AU9999', tail = '2026-12-21,1,3') =>
    JSON.stringify({ data: { code, market: 118, klines: [...rows, tail] } })
  const now = Date.parse('2026-12-18T07:30:00Z')
  assert.deepEqual(parseBars('au', raw(), now).at(-1), ['2026-12-18', 2])
  assert.equal(parseBars('au', raw(), now - 1).at(-1)![0], '2026-12-17')
  assert.throws(() => parseBars('au', raw('XAU'), now))
  assert.throws(() => parseBars('au', raw('AU9999', rows.at(-1)!), now))
})

test('月线取各月最后一笔，分位以收盘样本为分母，包含同价', () => {
  const closes = monthly([
    ['2026-01-13', 25],
    ['2026-01-30', 20],
    ['2026-02-03', 22],
  ])
  assert.deepEqual(closes, [
    ['2026-01-30', 20],
    ['2026-02-03', 22],
  ])
  assert.ok(Math.abs(move(closes, 1)! - 10) < 1e-8)
  assert.equal(move(closes, 2), null)
  const points: Point[] = initialGold.series.au.slice(-200).map(([d], i) => [d, i % 2 ? 5 : 10])
  const stats = position(points, 3)
  assert.equal(stats.rank, 50)
  assert.equal(stats.range, 0)
  assert.equal(stats.highGap, -50)
  assert.equal(technical(points).sma200, 7.5)
  assert.equal(wilderRSI(Array(20).fill(2)), null)
  assert.equal(wilderRSI(Array.from({ length: 16 }, (_, i) => i)), 100)
})

test('汇率按共同日期乘法折算，单边休市不补价，不足时无结果', () => {
  const a = '2026-02-12',
    b = '2026-02-13',
    c = '2026-02-16'
  const series: GoldData['series'] = {
    au: [
      [a, 100],
      [b, 105],
      [c, 110],
    ],
    xau: [
      [a, 200],
      [c, 220],
    ],
    cnh: [
      [a, 7],
      [b, 7.2],
      [c, 6.3],
    ],
    etf: [
      [a, 10],
      [c, 10.5],
    ],
    usd: [],
  }
  const x = compareGold(series, 1)!
  assert.equal(x.from, a)
  assert.equal(x.to, c)
  assert.ok(Math.abs(x.proxy + 1) < 1e-8)
  assert.ok(Math.abs(x.delta - 11) < 1e-8)
  assert.ok(Math.abs(x.tracking + 5) < 1e-8)
  assert.equal(compareGold(series, 2), null)
  assert.equal(compareGold(series, 0), null)
  for (const n of [5, 20, 60]) assert.ok(compareGold(initialGold.series, n))
})

test('内置指数成员数量和唯一性，异常文件不能覆盖现有快照', () => {
  for (const [i, info] of indices.entries()) {
    const s = initialBooks[i]
    assert.equal(s.id, info.code)
    assert.equal(s.members.length, info.size)
    assert.equal(new Set(s.members).size, info.size)
    assert.throws(() => parseMembers(new ArrayBuffer(256), info))
  }
})

test('补充样本校验除息及相同交易日，剔除盘中数据', () => {
  const a = '2026-03-02',
    b = '2026-03-03',
    c = '2026-03-04'
  const raw: [string, string, string][] = [
    [a, '', '10'],
    [b, '', '9.5'],
    [c, '', '10'],
  ]
  assert.deepEqual(
    supplemental(
      raw,
      [
        [a, '', '9.5'],
        [b, '', '9.5'],
        [c, '', '10'],
      ],
      a,
      b,
    ),
    [[b, 1]],
  )
  assert.throws(() =>
    supplemental(
      raw,
      [
        [a, '', '9.5'],
        [c, '', '9.5'],
        [c, '', '10'],
      ],
      a,
      b,
    ),
  )
  assert.throws(() => supplemental(raw, [], a, b))
})
test('分批建仓读取计划，窗口只能使用截至上月末的数据', () => {
  const rows = sample as ReturnRow[]
  const run = (n: number) => simulate(rows, 2020, 2023, 0.3, 'dca', 1, 0, 0, n, 2, '2020-06')
  assert.equal(run(1).trades, 1)
  assert.equal(run(4).trades, 4)
  assert.equal(run(4).path.at(-1)![0].slice(0, 7), '2020-05')
  assert.throws(() => run(0))
})
