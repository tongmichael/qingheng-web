import { buyAdvice, priceLabel } from '../packages/core/rating-tags'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from '../packages/core/backtest'
import { createAccount, processOrder } from '../packages/core/trading'
import { yearChange, evaluate, risk, completedDay } from '../packages/core/research'
import { type ReturnRow, type Asset } from '../packages/core/types'
import { seed, snapshot, archiveDate, archiveBook } from '../packages/market'
import { distribution, stockRE, valuationRows } from '../packages/market/providers/sources'
import { reviewTechnology, validDate } from '../packages/market/technology'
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
    assert.equal(v.status, o.etf ? '暂不适用' : (v.labels.price ?? '无法评估'))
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
test('收盘档案按行业计分，保留分歧、银行修正和指数边界', () => {
  const a = seed.rows.map((o) => evaluate(o, archiveDate, archiveBook.get(o.code)))
  assert.equal(a.filter((o) => o.points !== null).length, 10)
  const bank = a.find((o) => o.code === '600036')!
  assert.equal(bank.points, 46.3)
  assert.equal(bank.rating.reference, 41.22)
  assert.equal(bank.rating.bank?.adjustmentPct, -0.37)
  assert.equal(bank.status, '估值合理')
  assert.deepEqual(
    bank.rating.parts.map((p) => p.weight),
    [30, 70],
  )
  const hardware = a.find((o) => o.code === '002384')!
  assert.equal(hardware.status, '估值偏高')
  assert.equal(hardware.labels.condition, '倍数分歧')
  assert(a.filter((o) => o.etf).every((o) => o.status === '暂不适用' && o.points === null))
})
test('月末取最后一笔，现金流和收入列不能颠倒，盘中不能替换前一日收盘', () => {
  const bank = seed.rows.find((o) => o.code === '600036')!
  const rows = [
    ...Array.from({ length: 36 }, (_, i) =>
      new Date(Date.UTC(2023, 11 + i, 22)).toISOString().slice(0, 10),
    ),
    '2026-11-30',
    '2026-12-18',
    '2026-12-21',
  ]
  const input = valuationRows(
    bank.code,
    bank.sector!,
    bank.name,
    rows.map((d, i) => ({
      TRADE_DATE: d,
      PE_TTM: 7,
      PB_MRQ: 1,
      PCF_OCF_TTM: i + 2,
      PS_TTM: i + 4,
      CLOSE_PRICE: bank.close,
    })),
  )
  assert.deepEqual(input[0].history.at(-1), ['2026-11-30', 7, 1, 38, 40])
  assert.equal(input[0].history.length, 36)
  const o = { ...bank, quote: { ...bank.quote!, code: bank.code }, valuationRows: input }
  const prior = evaluate(o, '2026-12-18')
  assert.equal(prior.points, 50)
  assert.equal(prior.rating.status, 'limited')
  assert.equal(evaluate({ ...o, quoteOnly: true }, '2026-12-18').points, null)
  assert.equal(evaluate({ ...o, quote: { ...o.quote!, time: '10:30' } }, '2026-12-18').points, null)
  assert.equal(
    evaluate(
      {
        ...o,
        quote: { ...o.quote!, date: '2026-12-21', time: '10:30', close: 88 },
        date: '2026-12-21',
        close: 88,
      },
      '2026-12-18',
    ).points,
    50,
  )
  assert.equal(evaluate({ ...o, fallback: true }, '2026-12-18').points, null)
})
test('亏损且缺股息时，按行业可用权重决定能否展示评分', () => {
  const bank = seed.rows.find((o) => o.code === '600036')!
  const rows = Array.from({ length: 37 }, (_, i) => ({
    TRADE_DATE: new Date(Date.UTC(2023, 11 + i, 18)).toISOString().slice(0, 10),
    PE_TTM: -4,
    PB_MRQ: 1,
    PCF_OCF_TTM: null,
    PS_TTM: 3,
    CLOSE_PRICE: bank.close,
  }))
  const sample = (sector: string) => {
    const code = '600588',
      name = '测试样本'
    return evaluate(
      {
        ...bank,
        code,
        name,
        group: '个股',
        sector,
        dy: null,
        pe: -4,
        quote: { ...bank.quote!, code, dy: null, pe: -4 },
        valuationRows: valuationRows(code, sector, name, rows),
        ...distribution([], -4),
      },
      '2026-12-18',
    )
  }
  const software = sample('软件开发')
  assert.equal(software.rank, null)
  assert.equal(software.status, '估值合理')
  assert.equal(software.labels.condition, '盈利待核')
  assert.equal(software.points, 50)
  assert.deepEqual(
    software.rating.parts.map((p) => p.weight),
    [20, 80],
  )
  const telecom = sample('通信设备')
  assert.equal(telecom.points, null)
  assert(telecom.rating.notes.some((n) => n.includes('65%')))
})
test('日 PE 不计入缺失或负值，样本不足时隐藏分位', () => {
  const a: Asset['pes'] = Array.from({ length: 120 }, (_, i) => ['day', i + 1])
  assert.equal(distribution([...a, ['x', null], ['y', -1]], 60).rank, 50)
  assert.equal(distribution(a.slice(1), 2).rank, null)
  assert.equal(distribution(a, 0).rank, null)
  assert.equal(distribution(a, null).p20, null)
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

test('科技股财报必须与估值同股、同日、同价格和同市销率', () => {
  const s = archiveBook.get('002384')!.source!
  assert.equal(validDate('2026-02-30'), false)
  const x = {
    code: s.code,
    date: s.date,
    close: s.close,
    ps: s.current[4],
    marketCap: 1e10,
    reports: { code: s.code, balance: [], income: [], cash: [] },
  }
  assert.equal(reviewTechnology(s, s.date, x)?.available, false)
  for (const changed of [
    { code: '600036' },
    { date: '2026-12-17' },
    { close: s.close + 1 },
    { ps: null },
    { reports: { ...x.reports, code: '000001' } },
  ]) {
    assert.throws(() => reviewTechnology(s, s.date, { ...x, ...changed }), /不一致/)
  }
})

test('买入建议按公开价格和证据初筛，分数达到 65 也不能跳过核验', () => {
  const base = priceLabel(archiveBook.get('600036')!)
  const advice = (price: typeof base.price, score: number | null, condition = '完整') =>
    buyAdvice({ ...base, price, condition }, score, false, false).label
  assert.equal(advice('估值偏低', 65), '买入候选')
  assert.equal(advice('估值过低', 89), '买入候选')
  assert.equal(advice('估值偏低', 64.99), '继续观察')
  assert.equal(advice('估值合理', 50), '继续观察')
  assert.equal(advice('估值偏高', 30), '等待回落')
  assert.equal(advice('估值过高', 14), '暂不买入')
  for (const condition of ['倍数分歧', '盈利待核', '有限参考'])
    assert.equal(advice('估值偏低', 81, condition), '先核实')
  assert.equal(advice(null, null), '暂不判断')
  assert.equal(buyAdvice({ ...base, price: '估值偏低' }, 76, false, true).label, '暂不判断')
  assert.equal(buyAdvice(base, 50, true, false).label, '不适用')
})
