// 青衡 0.4 · 现金流与市值均以元计。所有输入由调用方按证券隔离。
export const technologyVersion = 'qh-tech/0.4.1'
type Cell = number | null
export type Filing = [period: string, notice: string, updated: string, ...fields: Cell[]]
export type Statements = { code: string; income: Filing[]; cash: Filing[]; balance: Filing[] }
export type TechQuote = {
  code: string
  sector: string
  date: string
  marketCap: number
  ps: number | null
  fallback?: boolean
  quoteOnly?: boolean
  riskWarning?: boolean
}
export type DcfModel = {
  sales: number
  startMargin: number
  endMargin: number
  turnover: number
  wacc: number
  terminal: number
}
export const techProfiles = [
  { name: '芯片与电子材料', sectors: ['半导体', '电子化学品Ⅱ'], margin: 0.14, turnover: 1.3 },
  { name: '软件与服务', sectors: ['软件开发', 'IT服务Ⅱ', 'IT服务'], margin: 0.16, turnover: 2.1 },
  { name: '通信运营', sectors: ['通信服务'], margin: 0.12, turnover: 1.3 },
  {
    name: '硬件与自动化',
    sectors: ['计算机设备', '通信设备', '光学光电子', '元件', '消费电子', '其他电子Ⅱ', '自动化设备'],
    margin: 0.085,
    turnover: 2.0,
  },
]
export const techProfile = (s: string) => techProfiles.find((p) => p.sectors.includes(s?.trim()))
const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const pos = (x: unknown): x is number => ok(x) && x > 0
const bounded = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const valid = (s: string) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  ok(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s
const days = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 86400000
const pct = (x: number) => Math.round(x * 10000) / 100
const prior = (d: string, n = 1) => String(+d.slice(0, 4) - n) + d.slice(4)
function visible(rows: Filing[], d: string) {
  const m = new Map<string, Filing>()
  for (const r of rows) {
    if (
      !Array.isArray(r) ||
      !valid(r[0]) ||
      !valid(r[1]) ||
      !valid(r[2]) ||
      r[0] > r[1] ||
      r[0] > r[2] ||
      r[1] >= d ||
      r[2] >= d ||
      !/(03-31|06-30|09-30|12-31)$/.test(r[0])
    )
      continue
    if (!m.has(r[0]) || m.get(r[0])![2] < r[2]) m.set(r[0], r)
  }
  return m
}
function ttm(m: Map<string, Filing>, d: string, i: number) {
  const a = m.get(d)?.[i]
  if (!ok(a)) return null
  if (d.endsWith('12-31')) return a
  const b = m.get(prior(d).slice(0, 4) + '-12-31')?.[i],
    c = m.get(prior(d))?.[i]
  return ok(b) && ok(c) ? a + b - c : null
}
// 营收增长率为小数。前五年逐步过渡到目标税后经营利润率，新增营收需要增量资本。
export function forwardEV(p: DcfModel, g: number): number {
  if (
    ![p.sales, p.startMargin, p.endMargin, p.turnover, p.wacc, p.terminal, g].every(ok) ||
    p.sales <= 0 ||
    p.turnover <= 0 ||
    p.terminal < 0 ||
    p.wacc <= p.terminal ||
    g <= -1 ||
    p.endMargin <= p.terminal / p.turnover
  )
    throw new RangeError('现金流假设无效')
  let sales = p.sales,
    pv = 0
  for (let y = 1; y <= 5; y++) {
    const next = sales * (1 + g)
    const margin = p.startMargin + ((p.endMargin - p.startMargin) * y) / 5
    const reinvest = Math.max(0, next - sales) / p.turnover
    pv += (next * margin - reinvest) / (1 + p.wacc) ** y
    sales = next
  }
  const fcff6 = sales * ((1 + p.terminal) * p.endMargin - p.terminal / p.turnover)
  return pv + fcff6 / (p.wacc - p.terminal) / (1 + p.wacc) ** 5
}
export type Root = {
  state: 'solved' | 'above' | 'below' | 'ambiguous' | 'invalid'
  growthPct: number | null
}
export function reverseDCF(p: DcfModel, enterpriseValue: number): Root {
  const none = (state: Root['state']): Root => ({ state, growthPct: null })
  if (!pos(enterpriseValue)) return none('invalid')
  try {
    let lo = -0.2,
      hi = 1
    const first = forwardEV(p, lo)
    if (!ok(first)) return none('invalid')
    let last = first
    for (let j = 1; j <= 120; j++) {
      const v = forwardEV(p, -0.2 + j / 100)
      if (!ok(v)) return none('invalid')
      if (v <= last) return none('ambiguous')
      last = v
    }
    if (enterpriseValue > last) return none('above')
    if (enterpriseValue < first) return none('below')
    for (let j = 0; j < 55; j++) {
      const mid = (hi + lo) / 2
      if (forwardEV(p, mid) < enterpriseValue) lo = mid
      else hi = mid
    }
    return { state: 'solved', growthPct: pct((lo + hi) / 2) }
  } catch {
    return none('invalid')
  }
}
// 共用严格时点及累计转滚动口径。行业适用范围由 security-review 决定。
export function statementStudy(f: Statements, asOf: string) {
  const skip = (reason: string) => ({ available: false as const, reason })
  if (!valid(asOf)) return skip('估值日无效')
  if (![f.balance, f.income, f.cash].every(Array.isArray)) return skip('缺少三张报表')
  const income = visible(f.income, asOf),
    cash = visible(f.cash, asOf),
    balance = visible(f.balance, asOf)
  const d = [...income.keys()]
    .filter((k) => cash.has(k) && balance.has(k))
    .sort()
    .at(-1)
  if (!d || days(asOf, d) > 600) return skip('缺少可核验公告及修订日期的三表同期记录')
  const inc = (i: number, n = 0) => ttm(income, prior(d, n), i)
  const sales = inc(3),
    older = inc(3, 2),
    previous = inc(3, 1),
    cost = inc(4),
    op = inc(5),
    finance = inc(6),
    profit = inc(7),
    rd = inc(8)
  const cfo = ttm(cash, d, 3),
    capex = ttm(cash, d, 4),
    b = balance.get(d)!
  if (
    !pos(sales) ||
    !pos(previous) ||
    !ok(cost) ||
    !ok(op) ||
    !ok(profit) ||
    !ok(cfo) ||
    !ok(capex) ||
    capex < 0 ||
    !ok(b[3]) ||
    !pos(b[10])
  )
    return skip('缺少有效的收入、利润、现金流、资本开支或净资产')
  const debt = [4, 5, 6, 7, 8, 11].reduce((a, i) => a + (ok(b[i]) ? b[i] : 0), 0)
  const netDebt = debt - b[3]

  const gm = 1 - cost / sales
  const priorCost = inc(4, 1)
  const quality = qualitySignals({
    sales,
    previous,
    profit,
    priorProfit: inc(7, 1),
    equity: b[10],
    priorEquity: balance.get(prior(d))?.[10] ?? null,
    gm,
    priorGm: ok(priorCost) ? 1 - priorCost / previous : null,
    cfo,
    capex,
    netDebt,
  })

  return {
    available: true as const,
    sales,
    older,
    previous,
    cost,
    op,
    finance,
    profit,
    rd,
    cfo,
    capex,
    netDebt,
    d,
    quality,
    minority: ok(b[9]) ? b[9] : 0,
    stale: days(asOf, d) > 250,
  }
}
export function technologyStudy(q: TechQuote, f: Statements, asOf: string) {
  const skip = (reason: string) => ({
    available: false as const,
    version: technologyVersion,
    code: q.code,
    asOf,
    reason,
  })
  const spec = techProfile(q.sector)
  if (!spec) return skip('未覆盖的科技细行业')
  if (
    !valid(asOf) ||
    q.code !== f.code ||
    q.date !== asOf ||
    q.fallback ||
    q.quoteOnly ||
    q.riskWarning ||
    !pos(q.marketCap) ||
    !pos(q.ps)
  )
    return skip('请核对收盘日期、证券、市值和滚动市销率')
  const base = statementStudy(f, asOf)
  if (!base.available) return skip(base.reason)
  const {
    sales,
    older,
    previous,
    cost,
    op,
    finance,
    profit,
    rd,
    cfo,
    capex,
    netDebt,
    d,
    quality,
    minority,
  } = base
  const ev = q.marketCap + netDebt + minority
  const start = q.marketCap / q.ps
  if (!pos(ev) || !pos(start)) return skip('企业价值或滚动收入非正')
  const gm = 1 - cost / sales,
    ebit = (op + (ok(finance) ? finance : 0)) / sales
  const startMargin = bounded(ebit > 0 ? ebit * 0.8 : ebit, -0.15, 0.3)
  const endMargin = bounded(
    0.65 * spec.margin + 0.35 * startMargin,
    spec.margin * 0.65,
    spec.margin * 1.45,
  )
  const turnover = spec.turnover
  const params = { sales: start, startMargin, endMargin, turnover, wacc: 0.1, terminal: 0.025 }
  const scenarios = [0.085, 0.1, 0.115].map((wacc) => ({
    waccPct: pct(wacc),
    ...reverseDCF({ ...params, wacc }, ev),
  }))
  const implied = scenarios[1]
  const yoy = sales / previous - 1
  const cagr = pos(older) ? Math.sqrt(sales / older) - 1 : null
  const anchor = bounded(cagr == null ? yoy : (yoy + cagr) / 2, -0.1, 0.4)
  const gap =
    implied.growthPct === null ? null : Math.round((implied.growthPct - pct(anchor)) * 100) / 100
  const fcf = cfo - capex
  const pressureScore = gap === null ? null : Math.round(100 * bounded(50 - 1.5 * gap, 0, 100)) / 100
  const warnings: string[] = []
  if (days(asOf, d) > 250) warnings.push('可验证报表较旧')
  if (!ok(finance)) warnings.push('财务费用缺失，按零近似')
  if (profit <= 0) warnings.push('尚未盈利')
  if (fcf <= 0) warnings.push('经营现金流未覆盖资本开支')
  if (gm <= endMargin) warnings.push('假设的税后经营利润率达到或超过已披露毛利率')
  if (implied.state !== 'solved') warnings.push('基准情景没有可报告的唯一解')
  const stage =
    profit <= 0 ? '亏损或投入期' : yoy >= 0.2 ? '收入快速增长' : yoy < 0 ? '收入收缩' : '稳定经营'
  const stress = expectationStress(params, ev, anchor)
  const confirmed =
    profit > 0 &&
    cfo > 0 &&
    fcf > 0 &&
    yoy >= 0 &&
    gm > endMargin &&
    ok(finance) &&
    days(asOf, d) <= 250 &&
    gap !== null &&
    gap <= 10
  return {
    available: true as const,
    version: technologyVersion,
    code: q.code,
    asOf,
    profile: spec.name,
    period: d,
    stage,
    marketCap: q.marketCap,
    enterpriseValue: ev,
    netDebt,
    params,
    scenarios,
    implied,
    reportedSales: sales,
    salesYoYPct: pct(yoy),
    twoYearCagrPct: cagr === null ? null : pct(cagr),
    benchmarkGrowthPct: pct(anchor),
    grossMarginPct: pct(gm),
    rdPct: ok(rd) ? pct(rd / sales) : null,
    cfo,
    capex,
    fcfProxy: fcf,
    profit,
    gapPp: gap,
    pressureScore,
    quality,
    stress,
    confirmed,
    warnings,
  }
}
export type TechResult = ReturnType<typeof technologyStudy>

// 研究对照，单列于公共估值标签之外。无可比较的隐含增速时不输出融合分。
export function techComparison(t: TechResult, relative: number | null) {
  if (
    !t.available ||
    t.pressureScore === null ||
    relative === null ||
    !ok(relative) ||
    relative < 0 ||
    relative > 100
  )
    return null
  const scale = (x: number) => bounded(x, 0, 100)
  const quality =
    (scale(50 + 2 * t.salesYoYPct) +
      scale(50 + (300 * t.fcfProxy) / t.reportedSales) +
      scale(50 + (250 * t.profit) / t.reportedSales)) /
    3
  return {
    quality: Math.round(quality * 100) / 100,
    score: Math.round((0.5 * relative + 0.25 * t.pressureScore + 0.25 * quality) * 100) / 100,
  }
}

// 独立的研究指标，不改公共价格标签。
export function qualitySignals(x: {
  sales: number
  previous: number
  profit: number
  priorProfit: Cell
  equity: number
  priorEquity: Cell
  gm: number
  priorGm: Cell
  cfo: number
  capex: number
  netDebt: number
}) {
  const { sales, previous, profit, priorProfit, equity, priorEquity, gm, priorGm, cfo, capex, netDebt } =
    x
  if (![sales, previous, equity].every(pos) || ![profit, gm, cfo, capex, netDebt].every(ok) || capex < 0)
    return null
  const roe = profit / equity
  const old = pos(priorEquity) && ok(priorProfit) ? priorProfit / priorEquity : null
  const checks = {
    盈利: profit > 0,
    经营现金流为正: cfo > 0,
    利润有现金支持: profit > 0 && cfo >= profit,
    自由现金流为正: cfo > capex,
    营收未缩减: sales >= previous,
    净负债可控: netDebt <= 0.5 * equity,
    毛利率稳定: ok(priorGm) ? gm >= priorGm - 0.01 : null,
    权益回报稳定: old === null ? null : roe >= old - 0.01,
  }
  const known = Object.values(checks).filter((v) => v !== null)
  const risks: string[] = []
  if (profit <= 0) risks.push('未盈利')
  if (cfo <= 0 || (profit > 0 && cfo < profit * 0.5)) risks.push('经营现金流偏弱')
  if (sales < previous * 0.9) risks.push('营收下滑超过10%')
  if (ok(priorGm) && gm < priorGm - 0.03) risks.push('毛利率下降超过3个百分点')
  if (old !== null && old > 0 && roe < 0.7 * old) risks.push('权益回报显著下降')
  if (netDebt > equity) risks.push('净负债超过净资产')
  return {
    checks,
    coverage: known.length,
    score: pct(known.filter(Boolean).length / known.length),
    risks,
    flag: risks.length >= 2,
    roePct: pct(roe),
  }
}
// 保持原模型的利润率过渡与终值假设，改变显式预测年数。
export function expectationStress(p: DcfModel, ev: number, g: number) {
  if (!pos(ev) || !ok(g) || g <= -1) return null
  try {
    if (!ok(forwardEV(p, g))) return null
  } catch {
    return null
  }
  const value = (n: number, m: number) => {
    let s = p.sales,
      pv = 0
    for (let i = 1; i <= n; i++) {
      const next = s * (1 + g)
      pv +=
        (next * (p.startMargin + ((m - p.startMargin) * i) / n) - Math.max(0, next - s) / p.turnover) /
        (1 + p.wacc) ** i
      s = next
    }
    return (
      pv +
      (s * ((1 + p.terminal) * m - p.terminal / p.turnover)) / (p.wacc - p.terminal) / (1 + p.wacc) ** n
    )
  }
  // 固定增速后 EV 对末年利润率为仿射函数，可直接反解。
  const a = value(5, 0),
    b = value(5, 1)
  if (!ok(a) || !ok(b) || b <= a) return null
  const margin = (ev - a) / (b - a)
  if (!ok(margin)) return null
  let years: number | null = null
  for (let n = 1; n <= 20; n++) {
    const v = value(n, p.endMargin)
    if (ok(v) && v >= ev) {
      years = n
      break
    }
  }
  return {
    anchorPct: pct(g),
    requiredMarginPct: pct(margin),
    marginGapPp: pct(margin - p.endMargin) || 0,
    years,
  }
}
export function researchScores(base: number | null, t: TechResult) {
  if (!ok(base) || !t.available || !t.quality || !t.stress) return null
  const q = t.quality,
    gap = t.stress.marginGapPp
  const quality = 0.85 * base + 0.15 * q.score
  const penalty = q.flag ? 15 : 0
  const pressure = bounded(gap, -10, 20) * 0.5
  const score = (s: number) => Math.round(100 * bounded(s, 0, 100)) / 100
  return {
    qualityOnly: score(quality),
    riskOnly: score(base - penalty),
    dcfOnly: score(base - pressure),
    candidate: score(quality - penalty - pressure),
  }
}
