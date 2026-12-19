/** 青衡 A 股收盘估值。公开函数只接收证券快照和统一的估值交易日。 */
export const MODEL = 'qh-cn-value/0.1.0' as const
type Financial = {
  date: string
  notice: string
  profit: number | null
  roe: number | null
  growth: number | null
  sales: number | null
  cash: number | null
  eps: number | null
}

// 结构兼容 packages/core/types.ts 的 Asset，无 Vue、数据库或用户设置依赖。
export interface StockInput {
  code: string
  name: string
  group: string
  sector?: string
  date: string
  close: number
  pe: number
  pb: number
  peDate: string
  pbDate?: string
  pes: ReadonlyArray<readonly [string, number | null]>
  quote: { date: string; time: string; close: number; code?: string; fallback?: boolean } | null
  reports?: readonly Financial[]
  fallback?: boolean
  quoteOnly?: boolean
  fund?: boolean
}
type Scenario = { low: number; base: number; high: number }
type History = {
  score: number
  months: number
  observed: number
  start: string
  end: string
  pePercentile: number
  pe: Scenario
  prices: Scenario
}
type Fundamental = {
  score: number
  method: 'bankPB' | 'twoStagePE'
  latest: string
  disclosed: string
  annualDates: string[]
  roePct: number
  growthPct: number
  terminalGrowthPct: number
  cashConversion: number | null
  multiples: Scenario
  prices: Scenario
}
export type ValueTag = '显著低估' | '偏低' | '合理' | '偏高' | '严重高估'
export type Valuation = {
  version: typeof MODEL
  asOf: string
  code: string
  close: number | null
  status: 'rated' | 'conflict' | 'unavailable' | 'unsupported'
  tag: ValueTag | '估值分歧' | '无法评估' | '暂不适用'
  score: number | null
  premiumPct: number | null
  reference: Scenario | null
  history: History | null
  fundamental: Fundamental | null
  reasons: string[]
  missing: string[]
  warnings: string[]
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const positive = (v: unknown): v is number => num(v) && v > 0
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi))
const round = (n: number, digits = 2) => Number(n.toFixed(digits))
const pct = (n: number) => round(100 * n, 1)
// 互为倒数的价格倍数得分互补，避免线性评分让溢价 50% 与溢价 300% 通通变成 0 分。
const scoreAt = (price: number, value: number) => round(100 / (1 + (price / value) ** 4), 1)
const day = (s: string) => Date.parse(s + 'T00:00:00Z') / 86400000
const validDate = (s: string) =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(day(s)) &&
  new Date(day(s) * 86400000).toISOString().slice(0, 10) === s
const month = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7))
const sorted = (a: number[]) => [...a].sort((x, y) => x - y)
function quantile(a: number[], q: number) {
  const i = (a.length - 1) * q,
    left = Math.floor(i)
  return a[left] + (a[Math.ceil(i)] - a[left]) * (i - left)
}
const scenario = (low: number, base: number, high: number): Scenario => ({ low, base, high })
const scale = (s: Scenario, x: number) => scenario(s.low * x, s.base * x, s.high * x)
const sane = (s: Scenario) => Object.values(s).every(positive) && s.low <= s.base && s.base <= s.high
const display = (s: Scenario) => scenario(round(s.low), round(s.base), round(s.high))

// 每个完整月只取最后一条，避免密集的近期报价或当月价格改变自身基准。
function historical(o: StockInput, asOf: string): History | string {
  if (!Array.isArray(o.pes)) return '缺少历史 PE 序列'
  const last = new Map<number, { date: string; value: number | null }>()
  const m = month(asOf)
  const seen = new Set<string>()
  for (const row of o.pes ?? []) {
    if (!Array.isArray(row) || !validDate(row[0])) return '历史 PE 日期无效'
    const [date, value] = row
    const k = month(date)
    if (k >= m || k < m - 36) continue
    if (seen.has(date)) return '历史 PE 日期重复'
    seen.add(date)
    if (!last.has(k) || last.get(k)!.date < date) last.set(k, { date, value })
  }
  const good = [...last.values()]
    .filter((x) => positive(x.value))
    .sort((a, b) => a.date.localeCompare(b.date))
  if (good.length < 24 || good.length < 0.8 * last.size || day(asOf) - day(good.at(-1)!.date) > 70)
    return '近36个完整月需至少24个正 PE 月样本，占有记录月份至少80%，最近样本距今不超过70天'
  const xs = sorted(good.map((x) => x.value!))
  const multiples = scenario(quantile(xs, 0.25), quantile(xs, 0.5), quantile(xs, 0.75))
  const rank = xs.reduce((s, x) => s + (x < o.pe ? 1 : x === o.pe ? 0.5 : 0), 0) / xs.length
  return {
    score: scoreAt(o.pe, multiples.base),
    months: xs.length,
    observed: last.size,
    start: good[0].date,
    end: good.at(-1)!.date,
    pePercentile: pct(rank),
    pe: multiples,
    prices: scale(multiples, o.close / o.pe),
  }
}

// 盈利中扣留支持增长的再投资部分。r 与 g 相等时逐年求和仍可用。
function justifiedPE(roe: number, g: number, terminal: number, r: number) {
  const payout = 1 - Math.max(0, g) / roe
  let pv = 0,
    discounted = 1
  for (let t = 1; t <= 5; t++) {
    discounted *= (1 + g) / (1 + r)
    pv += discounted * payout
  }
  return pv + (discounted * (1 + terminal) * (1 - terminal / roe)) / (r - terminal)
}
function fundamentals(
  o: StockInput,
  asOf: string,
  bank: boolean,
  warnings: string[],
): Fundamental | string {
  if (!Array.isArray(o.reports)) return '缺少已公告财报'
  // 公告只有日期没有时刻，收盘估值保守地从公告次日开始使用。
  const rows = (o.reports ?? [])
    .filter(
      (f) =>
        f &&
        validDate(f.date) &&
        /-(03-31|06-30|09-30|12-31)$/.test(f.date) &&
        validDate(f.notice) &&
        f.notice >= f.date &&
        f.notice < asOf,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.notice.localeCompare(a.notice))
  const reports = rows.filter((f, i) => i === 0 || rows[i - 1].date !== f.date)
  const latest = reports[0]
  if (!latest || day(asOf) - day(latest.date) > 200)
    return '缺少已公告且报告期末距估值日不超过200天的财报'
  if (
    o.reports.some(
      (f) =>
        f &&
        validDate(f.date) &&
        f.date > latest.date &&
        f.date < asOf &&
        (!validDate(f.notice) || f.notice < f.date),
    )
  )
    return '有更新的财报缺少有效公告日，无法确认估值时点'
  if (!positive(latest.profit)) return '最近一期归母净利润缺失或非正'
  if (!num(latest.growth) || !num(latest.sales)) return '缺少最新营收或归母净利润同比增速'
  const [a, b] = reports.filter((f) => f.date.endsWith('12-31'))
  if (
    !a ||
    !b ||
    day(asOf) - day(a.date) > 510 ||
    month(a.date) - month(b.date) !== 12 ||
    !positive(a.profit) ||
    !positive(b.profit) ||
    !positive(a.roe) ||
    !positive(b.roe)
  )
    return '需要最近连续两份盈利、ROE 为正且已公告的年报'
  if (latest.growth < -30 || latest.growth > 100 || latest.sales < -30 || latest.sales > 100)
    return '业绩变化超出稳定盈利模型范围，需核查一次性损益或经营转折'
  if (Math.abs(a.roe - b.roe) > 10) return '两年 ROE 相差超过10个百分点，稳定盈利假设不足'
  if (latest.growth < -10) warnings.push('最新归母净利润同比下降超过10%')
  const roe = clamp((a.roe + b.roe) / 200, 0, 0.3)
  if (roe < 0.04) return '两年平均 ROE 低于4%，不适用持续盈利假设'
  if (a.roe + b.roe > 60) warnings.push('模型将可持续 ROE 上限设为30%')
  let conversion: number | null = null
  const terminal = Math.min(0.025, roe / 2)
  let g = terminal
  if (bank) warnings.push('银行估值未纳入不良率、拨备及资本充足率，需另行核查')
  if (!bank) {
    if (!positive(a.eps) || !positive(b.eps) || !num(a.cash) || !num(b.cash))
      return '缺少两年每股经营现金流或正的基本每股收益'
    conversion = (a.cash + b.cash) / (a.eps + b.eps)
    if (!num(conversion) || conversion < 0.5)
      return '两年经营现金流对盈利的覆盖低于50%，盈利估值依据不足'
    if (conversion < 0.8) warnings.push('两年经营现金流覆盖不足80%，需复核应收和存货')
    if (!num(a.growth) || !num(b.growth) || !num(a.sales) || !num(b.sales))
      return '缺少两份年报的营收或归母净利润同比'
    // 年报与最新累计期重复时只用两期，营收和利润较慢者约束增长。
    const data = latest.date === a.date ? [a, b] : [latest, a, b]
    const med = (k: 'growth' | 'sales') => quantile(sorted(data.map((f) => f[k]!)), 0.5)
    g = clamp(Math.min(med('growth'), med('sales')) / 100, -0.05, Math.min(0.15, 0.8 * roe))
  }
  const multiple = (r: number) =>
    bank ? (roe - terminal) / (r - terminal) : justifiedPE(roe, g, terminal, r)
  const multiples = scenario(multiple(0.115), multiple(0.1), multiple(0.085))
  const prices = scale(multiples, o.close / (bank ? o.pb : o.pe))
  if (!sane(prices)) return '基本面估值计算无效'
  return {
    score: scoreAt(o.close, prices.base),
    method: bank ? 'bankPB' : 'twoStagePE',
    latest: latest.date,
    disclosed: latest.notice,
    annualDates: [a.date, b.date],
    roePct: pct(roe),
    growthPct: pct(g),
    terminalGrowthPct: pct(terminal),
    cashConversion: conversion === null ? null : round(conversion, 3),
    multiples,
    prices,
  }
}

/** asOf 为已收盘的目标交易日 YYYY-MM-DD，由行情服务统一指定，禁止传用户偏好。 */
export function rateStock(o: StockInput, asOf: string): Valuation {
  const out: Valuation = {
    version: MODEL,
    asOf,
    code: o.code,
    close: positive(o.close) ? o.close : null,
    status: 'unavailable',
    tag: '无法评估',
    score: null,
    premiumPct: null,
    reference: null,
    history: null,
    fundamental: null,
    reasons: [],
    missing: [],
    warnings: [],
  }
  function stop(reason: string, unsupported = false) {
    if (unsupported) {
      out.status = 'unsupported'
      out.tag = '暂不适用'
    } else out.missing.push(reason)
    out.reasons.push(reason)
    return out
  }
  if (
    o.fund ||
    ['宽基', '红利'].includes(o.group) ||
    !/^(?:60[0135]|68[89]|00[0123]|30[01]|920)\d{3}$/.test(o.code)
  )
    return stop('只覆盖符合网站代码规则的 A 股个股', true)
  if (
    !validDate(asOf) ||
    o.date !== asOf ||
    o.peDate !== asOf ||
    o.fallback ||
    o.quoteOnly ||
    o.quote?.fallback
  )
    return stop('需要目标交易日的完整行情与估值，不能使用回退快照或仅更新报价的数据')
  const q = o.quote
  if (
    !q ||
    q.date !== asOf ||
    (q.code && q.code !== o.code) ||
    !positive(o.close) ||
    q.close !== o.close ||
    !/^(1[5-9]|2[0-3]):[0-5]\d$/.test(q.time)
  )
    return stop('缺少对应证券15点后同日收盘报价或价格不一致')
  if (!positive(o.pe)) return stop('滚动 PE 缺失或非正，不能据此判断便宜')
  const h = historical(o, asOf)
  if (typeof h === 'string') return stop(h)
  if (!sane(h.prices)) return stop('无法计算历史估值参考价')
  out.history = { ...h, pe: display(h.pe), prices: display(h.prices) }
  out.reasons.push(
    '当前 PE ' +
      round(o.pe) +
      ' 倍，过去 ' +
      h.months +
      ' 个有效月份的中位数为 ' +
      round(h.pe.base) +
      ' 倍，分位 ' +
      h.pePercentile +
      '%',
  )
  if (!o.sector?.trim() || !o.name?.trim()) return stop('需要行业和证券简称以确定模型适用范围')
  if (/^(?:S?\*?ST|退市)|退$/i.test(o.name.trim())) return stop('风险警示或退市整理证券需另行分析', true)
  if (
    /煤炭|钢铁|有色|金属矿|金属材料|铜矿|锂矿|油气开采|石油开采|石油石化|航运|房地产|保险|券商|证券|多元金融|非银|农林牧渔|养殖/.test(
      o.sector,
    )
  )
    return stop('该行业需周期正常化或专属估值，只展示历史倍数', true)
  const bank = /银行/.test(o.sector)
  if (bank && (!positive(o.pb) || (o.pbDate !== undefined && o.pbDate !== asOf)))
    return stop('银行模型需要同日有效 PB')
  const f = fundamentals(o, asOf, bank, out.warnings)
  if (typeof f === 'string') return stop(f)
  out.fundamental = { ...f, prices: display(f.prices), multiples: display(f.multiples) }
  const a = h.prices.base,
    b = f.prices.base,
    p = o.close
  out.reasons.push(
    (bank ? '银行稳态 PB ' : '两阶段盈利估值') +
      '参考价 ' +
      round(b) +
      ' 元，历史 PE 参考价 ' +
      round(a) +
      ' 元',
  )
  const lo = Math.min(a, b),
    hi = Math.max(a, b)
  if (hi / lo >= 2 || (p / lo >= 1.1 && p / hi <= 0.9)) {
    out.status = 'conflict'
    out.tag = '估值分歧'
    out.reasons.push('两种估值相差过大或方向相反，保留分项，暂停合成')
    return out
  }
  // 等权几何平均，两种参考价格按比例对称。绝不引用自选池、用户成本或持仓。
  const blend = (k: keyof Scenario) => Math.sqrt(h.prices[k]) * Math.sqrt(f.prices[k])
  const reference = scenario(blend('low'), blend('base'), blend('high'))
  if (!sane(reference) || reference.low < 0.005 || !num((p / reference.base) * 100))
    return stop('估值参考价超出可显示范围')
  const premium = pct(p / reference.base - 1)
  const highAgreement = p / hi >= 1.1 && p > reference.high
  const lowAgreement = p / lo <= 0.9 && p < reference.low
  out.status = 'rated'
  out.reference = display(reference)
  out.premiumPct = premium
  out.score = scoreAt(p, reference.base)
  out.tag =
    premium >= 40 && highAgreement
      ? '严重高估'
      : premium >= 10
        ? '偏高'
        : premium <= -30 && lowAgreement
          ? '显著低估'
          : premium <= -10
            ? '偏低'
            : '合理'
  out.reasons.push('收盘价相对基准价' + (premium >= 0 ? '溢价' : '折价') + Math.abs(premium) + '%')
  if ((premium >= 40 && !highAgreement) || (premium <= -30 && !lowAgreement))
    out.warnings.push('两项估值或敏感性区间未共同确认极端评级')
  if (p >= reference.low && p <= reference.high)
    out.warnings.push('现价位于敏感性区间内，调整假设可能改变结论')
  return out
}
