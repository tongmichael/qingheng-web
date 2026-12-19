import { isIndex, type Asset, type Settings } from './types'
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length
// 以上一自然年末可得收盘为基期，不额外加回分红。
export function yearChange(o: Pick<Asset, 'date' | 'series' | 'close'>) {
  const prev = String(Number(o.date.slice(0, 4)) - 1)
  const base = o.series.findLast(([d]) => d.startsWith(prev + '-'))?.[1]
  return base && base > 0 ? (o.close / base - 1) * 100 : null
}
export function risk(values: number[]) {
  let high = values[0],
    dd = 0
  for (const x of values) {
    high = Math.max(high, x)
    dd = Math.min(dd, x / high - 1)
  }
  const r = values.slice(1).map((v, i) => v / values[i] - 1),
    mu = mean(r)
  return { dd: dd * 100, vol: Math.sqrt(mean(r.map((x) => (x - mu) ** 2)) * 242) * 100 }
}
const thresholds: Record<string, number> = { 宽基: 2.5, 红利: 4.5, 银行: 4.5, 央企: 4, 科技: 2, 个股: 4 }
export const strategies = [
  { name: '综合', weights: [45, 25, 20, 10] },
  { name: '相对价值', weights: [80, 20, 0, 0] },
  { name: '股息优先', weights: [20, 60, 20, 0] },
  { name: '低波防守', weights: [25, 15, 60, 0] },
  { name: '趋势过滤', weights: [0, 0, 40, 60] },
]
export const factorNames = ['估值', '股息', '低波', '趋势']
export const age = (date?: string, now = Date.now()) =>
  date && Number.isFinite(Date.parse(date)) ? (now - Date.parse(date)) / 86400000 : Infinity
export function evaluate(o: Asset, s: Settings, now = Date.now()) {
  const values = o.series.slice(-241).map((r) => r[1])
  const { dd, vol } = risk(values),
    ma = mean(values.slice(-200)),
    required = thresholds[o.group] ?? 4
  const factors = [
    100 - o.rank,
    Math.min(100, (o.dy / required) * 80),
    Math.max(0, 100 - 2 * vol),
    o.close >= ma ? 100 : 30,
  ]
  const models = strategies.map(({ name, weights }) => ({
    name,
    weights,
    score: Math.round(weights.reduce((a, b, i) => a + (factors[i] * b) / 100, 0)),
  }))
  const points = models[0].score
  const checks: [string, boolean][] = [
    ['PE 分位 ≤ ' + s.pe + '%', o.rank <= s.pe],
    ['股息率 ≥ ' + required + '%', o.dy >= required],
    ['年化波动 ≤ ' + s.vol + '%', vol <= s.vol],
    ['回撤幅度 ≤ ' + s.loss + '%', -dd <= s.loss],
    ['价格不低于 200 日均线', o.close >= ma],
    ['综合评分 ≥ 70', points >= 70],
  ]
  const f = o.reports?.[0]
  const stale =
    !!o.fallback ||
    o.peDate !== o.date ||
    [o.date, o.peDate, o.ref].some((d) => !Number.isFinite(Date.parse(d))) ||
    age(o.date, now) > 7 ||
    age(o.peDate, now) > 7 ||
    age(o.ref, now) > 35 ||
    (!isIndex(o) && (!o.quote || age(f?.date, now) > 200))
  const deterioration =
    !isIndex(o) && !!f && (f.profit == null || f.profit <= 0 || f.growth == null || f.growth < -20)
  const flag = vol > s.vol || -dd > s.loss || deterioration
  const missing = checks.filter((c) => !c[1]).map((x) => x[0])
  const status = stale
    ? '数据待更新'
    : o.rank >= s.high
      ? '估值偏高'
      : flag
        ? '风险偏高'
        : missing.length === 0
          ? '建议买入'
          : points < 60
            ? '暂不买入'
            : missing.length === 1
              ? '接近达标'
              : '继续观察'
  const reason = stale
    ? '须核对行情、估值或财报日期'
    : status === '估值偏高'
      ? 'PE 分位已达到 ' + s.high + '%'
      : deterioration
        ? '财报未通过风险筛查'
        : flag
          ? '波动或回撤超限'
          : !missing.length
            ? '六项通过，可研究分批买入'
            : points < 60
              ? '综合分不足 60 分'
              : missing.length === 1
                ? '仅差一项条件'
                : '还有 ' + missing.length + ' 项未通过'
  return {
    ...o,
    ytd: o.ytd ?? yearChange(o),
    dd,
    vol,
    ma,
    required,
    points,
    models,
    factors,
    checks,
    flag,
    stale,
    status,
    deterioration,
    missing,
    reason,
  }
}
export type Analysis = ReturnType<typeof evaluate>
export const signals = [
  '建议买入',
  '接近达标',
  '继续观察',
  '暂不买入',
  '估值偏高',
  '风险偏高',
  '数据待更新',
]
export function eligible(
  o: Analysis | undefined,
  p: { date: string; fallback?: boolean },
  now = Date.now(),
) {
  return !!o && o.status === '建议买入' && !p.fallback && o.date === p.date && age(p.date, now) <= 7
}
export function quality(o: Asset) {
  const f = o.reports?.[0]
  if (!f || f.roe == null || f.sales == null || f.growth == null) return null
  const clamp = (n: number) => Math.max(0, Math.min(100, n))
  return Math.round(
    0.4 * clamp((f.roe / 15) * 100) + 0.35 * clamp(50 + 2 * f.growth) + 0.25 * clamp(50 + 2 * f.sales),
  )
}
