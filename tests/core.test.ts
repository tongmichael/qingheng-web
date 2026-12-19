import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from '../packages/core/backtest'
import { createAccount, processOrder } from '../packages/core/trading'
import { yearChange, evaluate, risk, completedDay } from '../packages/core/research'
import { type ReturnRow, type Asset } from '../packages/core/types'
import { seed, snapshot, archiveDate, archiveBook } from '../packages/market'
import { distribution, stockRE } from '../packages/market/providers/sources'
import raw from '../packages/market/data/history.json'
const data = raw as ReturnRow[]

test('年初至今按上年最后一个收盘价计算，无基期则不展示', () => {
  const o: Pick<Asset, 'close' | 'date' | 'series'> = {
    close: 105,
    date: '2026-10-01',
    series: [
      ['2025-12-29', 90],
      ['2025-12-30', 100],
      ['2026-10-01', 105],
    ],
  }
  assert(Math.abs(yearChange(o)! - 5) < 1e-9)
  assert.equal(yearChange({ ...o, series: o.series.slice(-1) }), null)
  assert(
    seed.rows.every(
      (x) => x.quote?.volume != null && x.quote.volume >= 0 && x.quote.cap != null && x.quote.cap > 0,
    ),
  )
})
test('价格时间序列和历史样本完整', () => {
  assert.equal(seed.rows.length, 16)
  assert.equal(seed.funds.length, 6)
  for (const [i, row] of data.entries()) {
    assert(!i || data[i - 1][0] < row[0])
    assert(row.length === 4 && row.slice(1).every((x) => +x > 0.8 && +x < 1.2))
  }
  for (const o of seed.rows) {
    const v = evaluate(o, archiveDate)
    assert.equal(o.series.length, 241)
    assert.equal(o.date, o.series.at(-1)![0])
    assert.equal(o.close, o.series.at(-1)![1])
    assert(v.dd <= 0 && v.vol >= 0)
    assert.equal(v.status, v.rating.tag)
    assert.equal(v.points, v.rating.score)
    assert(v.points === null || (v.points >= 0 && v.points <= 100))
    if (o.etf) assert(seed.funds.some((f) => f.code === o.etf))
  }
})
test('上证指数决定公共日期，盘中取前收，回退行情不冒充实时估值', () => {
  const b = seed.benchmark
  assert.equal(completedDay(b), archiveDate)
  assert.equal(completedDay({ ...b, quote: { ...b.quote, time: '11:30' } }), b.series.at(-2)![0])
  assert.equal(completedDay(snapshot().benchmark), null)
  for (const o of snapshot().rows) {
    assert.equal(evaluate(o, archiveDate).points, null)
    if (!o.etf) {
      const archived = archiveBook.get(o.code)!
      const v = evaluate(o, archiveDate, archived)
      assert.equal(v.published, true)
      assert.equal(v.fallback, true)
      assert.equal(v.points, archived.score)
      assert.equal(evaluate(o, '2027-01-04', archived).points, null)
    }
  }
})
test('固定收盘样本核对全站合成评级、分歧与行业排除', () => {
  const data = seed.rows.map((o) => evaluate(o, archiveDate))
  assert.equal(data.filter((o) => o.points !== null).length, 3)
  assert.equal(data.filter((o) => o.status === '估值分歧').length, 5)
  const cmb = data.find((o) => o.code === '600036')!
  assert.equal(cmb.points, 71.7)
  assert.equal(cmb.status, '偏低')
  const bank = data.find((o) => o.code === '601398')!
  assert(bank.rating.history && bank.rating.fundamental)
  assert.equal(bank.points, null)
  assert(data.filter((o) => o.etf).every((o) => o.status === '暂不适用' && o.points === null))
})
test('估值不计入缺失或负值，样本不足时中止', () => {
  const a: Asset['pes'] = Array.from({ length: 120 }, (_, i) => ['day', i + 1])
  assert.equal(distribution([...a, ['x', null], ['y', -1]], 60).rank, 50)
  assert.throws(() => distribution(a.slice(1), 2))
  assert.throws(() => distribution(a, 0))
  assert.equal(risk([10, 20, 10, 14]).dd, -50)
  assert(!stockRE.test('123456&url=x'))
})
test('108 种回测组合的年度收益和净值相符', () => {
  let n = 0
  for (const w of [0, 0.15, 1])
    for (const m of ['trend', 'hold', 'dca'] as const)
      for (const asset of [1, 2] as const)
        for (const safe of [0, 1.5, 'bond'] as const)
          for (const start of [2015, 2026]) {
            const r = simulate(data, start, start === 2015 ? 2025 : 2026, w, m, asset, safe, 0.0003)
            assert(r.nav > 0 && r.dd <= 0 && Number.isFinite(r.cagr))
            assert(Math.abs(r.years.reduce((a, [, x]) => a * (1 + x), 1) - r.nav) < 1e-9)
            if (!w && !safe) assert.equal(r.nav, 1)
            n++
          }
  assert.equal(n, 108)
  assert(Math.abs(simulate(data, 2015, 2025, 1, 'hold', 1, 0, 0).dd + 0.4544) < 0.001)
})
test('修改未来价格不影响过往信号与净值', () => {
  const day = '2019-01-02'
  const changed = data.map((d): ReturnRow => (d[0] > day ? [d[0], 1, 1, 1] : d))
  const trend = (a: ReturnRow[]) =>
    simulate(a, 2015, 2025, 0.5, 'trend', 1, 0, 0).path.filter((x) => x[0] <= day)
  assert.deepEqual(trend(data), trend(changed))
  assert.throws(() => simulate(data, 2025, 2024, 0.5, 'trend', 1, 0, 0))
  assert.throws(() => simulate(data, 2015, 2025, 2, 'trend', 1, 0, 0))
})
const s = { code: '600036', name: '测试', close: 42, date: '2026-12-18' }
test('交易不可变、单笔费用、仓位上限和非法数量', () => {
  const x = createAccount()
  const a = processOrder(x, s, 'buy', 200, 15)
  assert.equal(a.cash, 91595)
  assert.equal(x.cash, 100000)
  assert.equal(x.logs.length, 0)
  assert.throws(() => processOrder(a, s, 'buy', 200, 15), /上限/)
  assert.throws(() => processOrder(a, s, 'sell', 300, 15))
  for (const n of [-100, 0, 10, Infinity, NaN]) assert.throws(() => processOrder(x, s, 'buy', n, 15))
  assert.throws(() => processOrder(x, s, 'buy', 10000, 15), /不足/)
})
test('T+1、卖出旧仓与分批清仓的已实现盈亏', () => {
  const x = processOrder(createAccount(), s, 'buy', 200, 15)
  assert.throws(() => processOrder(x, s, 'sell', 100, 15, '', 0, true), /T\+1/)
  const next = { ...s, date: '2026-12-21', close: 43 }
  const a = processOrder(x, next, 'sell', 100, 15, '', 0, true)
  assert.equal(a.logs.at(-1)!.realized, 90.35)
  const b = processOrder(a, next, 'sell', 100, 15, '', 0, true)
  assert.equal(b.cash, 100180.7)
  assert.deepEqual(b.holdings, {})
})
test('ETF 卖出不计股票模拟税费', () => {
  const p = { ...s, fund: true }
  const x = processOrder(createAccount(), p, 'buy', 100, 15)
  assert.equal(processOrder(x, p, 'sell', 100, 15).cash, 99990)
})
