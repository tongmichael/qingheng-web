import test from 'node:test'
import assert from 'node:assert/strict'
import {
  qualitySignals,
  expectationStress,
  researchScores,
  technologyStudy,
  forwardEV,
  reverseDCF,
  type Statements,
  type Filing,
  techComparison,
} from '../packages/core/tech-dcf'
import { type IndustrySnapshot, industryValue, type Multiple } from '../packages/core/industry-value'
import { plainValuation, priceLabel, ratingTags } from '../packages/core/rating-tags'
import {
  companyReview,
  qualityScope,
  reviewSecurity,
  toStatements,
  personalTags,
} from '../packages/core/security-review'
const model = { sales: 100, startMargin: 0.1, endMargin: 0.14, turnover: 2, wacc: 0.1, terminal: 0.025 }
const day = '2026-05-20',
  code = '600000'
const q = { code, sector: '软件开发', date: day, marketCap: 120, ps: 1.2 }
const f = (vals: number[]): Filing[] =>
  [2023, 2024, 2025].map((y) => [y + '-12-31', y + 1 + '-03-20', y + 1 + '-04-05', ...vals])
const filings: Statements = {
  code,
  income: f([100, 45, 14, 1, 10, 12, 9]),
  cash: f([16, 6]),
  balance: f([30, 10, 0, 0, 0, 0, 0, 80, 0]),
}
const tech = technologyStudy(q, filings, day)
function asset(p: number, sector = '软件开发'): IndustrySnapshot {
  const history: Multiple[] = Array.from({ length: 36 }, (_, i) => [
    new Date(Date.UTC(2026, 3 - i, 25)).toISOString().slice(0, 10),
    10,
    2,
    8,
    2,
  ])
  return { code, sector, date: day, close: 10 * p, current: [day, 10 * p, 2 * p, 8 * p, 2 * p], history }
}
const x = { code, asOf: day, holding: false, tradeRisk: 'pass' as const, fundamentals: 'pass' as const }
test('独立核对零增长永续年金与反算', () => {
  const m = { ...model, terminal: 0, endMargin: 0.1 }
  assert.ok(Math.abs(forwardEV(m, 0) - 100) < 1e-8)
  assert.equal(Math.abs(reverseDCF(m, 100).growthPct!), 0)
})
test('负增长、零增长、高增长和搜索端点可逆', () => {
  for (const g of [-0.2, -0.12, 0, 0.05, 0.35, 0.8, 1]) {
    const r = reverseDCF(model, forwardEV(model, g))
    assert.equal(r.state, 'solved')
    assert.ok(Math.abs(r.growthPct! - g * 100) < 1e-6)
  }
})
test('企业价值越大、折现率越高，所需增速越高', () => {
  const r = (ev: number, wacc: number) => reverseDCF({ ...model, wacc }, ev).growthPct!
  assert.ok(r(220, 0.1) > r(180, 0.1))
  assert.ok(r(220, 0.115) > r(220, 0.085))
})
test('无解、非单调与非法假设不能伪装成精确增长', () => {
  assert.equal(reverseDCF(model, 1e9).state, 'above')
  assert.equal(reverseDCF(model, 1).state, 'below')
  assert.equal(reverseDCF({ ...model, wacc: 0.025 }, 100).state, 'invalid')
  assert.equal(reverseDCF({ ...model, endMargin: 0.05, turnover: 1 }, 100).state, 'ambiguous')
  assert.equal(reverseDCF(model, NaN).growthPct, null)
})
test('现金、借款及资本开支口径', () => {
  assert.ok(tech.available)
  assert.equal(tech.enterpriseValue, 100)
  assert.equal(tech.fcfProxy, 10)
  assert.equal(tech.rdPct, 12)
  assert.equal(tech.params.sales, 100)
  assert.equal(tech.confirmed, true)
  assert.equal(techComparison(tech, null), null)
})
test('三张报表只用当时已知的版本，并正确拼累计期TTM', () => {
  const a = structuredClone(filings)
  a.income.push(
    ['2026-03-31', '2026-04-20', '2026-04-20', 40, 20, 5, 0, 4, 2, 3],
    ['2025-03-31', '2025-04-20', '2025-04-20', 30, 15, 4, 0, 3, 1, 2],
    ['2024-03-31', '2024-04-20', '2024-04-20', 26, 12, 3, 0, 2, 1, 2],
  )
  a.cash.push(
    ['2026-03-31', '2026-04-20', '2026-04-20', 6, 2],
    ['2025-03-31', '2025-04-20', '2025-04-20', 4, 2],
  )
  a.balance.push(['2026-03-31', '2026-04-20', day, 30, 10, 0, 0, 0, 0, 0, 80, 0])
  assert.deepEqual(technologyStudy(q, a, day), tech)
  a.balance.at(-1)![2] = '2026-05-19'
  const t = technologyStudy(q, a, day)
  assert.ok(t.available)
  assert.equal(t.reportedSales, 110)
  assert.equal(t.fcfProxy, 12)
})
test('亏损股仍可查看反向模型，不生成买入', () => {
  const a = structuredClone(filings)
  a.income[2][7] = -1
  const t = technologyStudy(q, a, day)
  assert.ok(t.available)
  assert.equal(t.confirmed, false)
  assert.equal(
    ratingTags(industryValue(asset(0.6), day), { ...x, sector: q.sector, tech: t }).action,
    '观察',
  )
})
test('同一价格比例在科技、消费、传统行业对应同一标签', () => {
  for (const sector of ['半导体', '白酒Ⅱ', '钢铁', '软件开发', '银行Ⅱ']) {
    for (const [p, tag] of [
      [0.7, '估值过低'],
      [0.9, '估值偏低'],
      [1, '估值合理'],
      [1.1, '估值偏高'],
      [1.4, '估值过高'],
    ] as const) {
      const a = asset(p, sector)
      if (sector === '银行Ⅱ')
        a.bank = [
          ['2024-12-31', '2025-04-01', '2025-04-01', 1, 200, 10, 2],
          ['2025-12-31', '2026-04-01', '2026-04-01', 1, 200, 10, 2],
        ]
      assert.equal(priceLabel(industryValue(a, day)).price, tag)
    }
  }
})
test('公共估值独立于持仓，缺风险核验、数据错位不出买入', () => {
  const a = reviewSecurity(asset(0.6), day, { code, date: day, marketCap: 120, reports: filings })
  assert.equal(personalTags(a, x).action, '可考虑买入')
  assert.equal(personalTags(a, { ...x, holding: true }).action, '持有')
  assert.equal(personalTags(a, { ...x, tradeRisk: 'unknown' }).action, '暂不判断')
  assert.equal(personalTags(a, { ...x, fundamentals: 'blocked' }).action, '复核风险')
  assert.equal(personalTags(a, { ...x, code: '000001' }).action, '暂不判断')
  assert.equal(personalTags(reviewSecurity(asset(0.6), day), x).action, '暂不判断')
  assert.equal(a.labels.price, '估值过低')
})
test('日期或数据异常时无公共价格标签，非科技股仍可走统一流程', () => {
  assert.equal(reviewSecurity(asset(0.6), '2026-05-19').labels.price, null)
  assert.equal(personalTags(reviewSecurity(asset(0.6, '白酒Ⅱ'), day), x).action, '可考虑买入')
  assert.equal(personalTags(reviewSecurity(asset(1.5, '钢铁'), day), x).action, '复核风险')
  assert.equal(technologyStudy({ ...q, marketCap: 0 }, filings, day).available, false)
  assert.equal(technologyStudy({ ...q, code: '000001' }, filings, day).available, false)
})
test('报表适配层拒绝混入其他证券或币种', () => {
  const data = { income: [{ SECURITY_CODE: code, CURRENCY: 'USD' }], cash: [], balance: [] }
  assert.throws(() => toStatements(code, data), /人民币/)
  assert.throws(() => toStatements('000001', data), /不一致/)
})

test('利润率反解与原正向模型吻合，超界和非法输入有明确输出', () => {
  for (const g of [-0.1, 0, 0.2, 0.4]) {
    const ev = forwardEV(model, g)
    const t = expectationStress(model, ev, g)
    assert.equal(t?.requiredMarginPct, 14)
    assert.equal(t?.marginGapPp, 0)
    assert.ok(t?.years && t.years <= 5)
  }
  assert.equal(expectationStress(model, 1e10, 0.1)?.years, null)
  assert.equal(expectationStress(model, 0, 0.1), null)
  assert.equal(expectationStress({ ...model, wacc: 0.02 }, 10, 0.1), null)
})
test('质量检查正确处理缺历史、经营风险与无效权益', () => {
  const a = {
    sales: 100,
    previous: 100,
    profit: 10,
    priorProfit: null,
    equity: 100,
    priorEquity: null,
    gm: 0.4,
    priorGm: null,
    cfo: 15,
    capex: 4,
    netDebt: 20,
  }
  assert.equal(qualitySignals(a)?.coverage, 6)
  assert.equal(qualitySignals(a)?.score, 100)
  assert.equal(qualitySignals({ ...a, equity: 0 }), null)
  assert.equal(qualitySignals({ ...a, previous: 120, cfo: -1 })?.flag, true)
  assert.equal(qualitySignals({ ...a, priorGm: 0.5, priorEquity: 100, priorProfit: 20 })?.flag, true)
})
test('试验分不回填空分，不改变基础估值及标签', () => {
  const v = industryValue(asset(0.7), day),
    before = priceLabel(v)
  assert.equal(researchScores(null, tech), null)
  assert.ok(researchScores(v.score, tech))
  assert.deepEqual(before, priceLabel(v))
})

test('非金融财务检查不依赖正市销率，专属行业与错日不能套用', () => {
  const item = asset(1, '电力')
  item.current[4] = null
  const extra = { code, date: day, marketCap: 120, reports: filings }
  const r = companyReview(item, day, extra)
  assert.equal(r.quality?.score, 100)
  assert.equal(r.technology, null)
  assert.equal(qualityScope('银行Ⅱ'), 'bank')
  for (const sector of ['银行Ⅱ', '保险Ⅱ', '房地产开发', '证券Ⅱ', '未知'])
    assert.throws(() => companyReview({ ...item, sector }, day, extra))
  assert.throws(() => companyReview(item, day, { ...extra, date: '2026-05-19' }))
  assert.throws(() => companyReview(item, day, { ...extra, reports: { ...filings, code: '000001' } }))
  assert.throws(() => companyReview({ ...item, riskWarning: true }, day, extra))
})

test('一句话评估严格沿用五档，过期、无数据与指数均不作价格判断', () => {
  for (const [p, text] of [
    [0.55, '明显偏便宜'],
    [0.85, '偏便宜'],
    [1, '接近平常水平'],
    [1.25, '偏贵'],
    [1.55, '明显偏贵'],
  ] as const) {
    const v = industryValue(asset(p), day)
    assert.ok(plainValuation('样例', v, false, false).includes(text))
    assert.ok(plainValuation('样例', v, false, true).includes('已过期'))
    assert.ok(plainValuation('指数', v, true, false).includes('一篮子'))
  }
  const v = industryValue({ ...asset(1), history: [] }, day)
  assert.ok(plainValuation('样例', v, false, false).includes('无法判断'))
})
