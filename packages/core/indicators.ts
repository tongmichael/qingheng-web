import type { Point } from './types'

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
/** SMA seed, then exponential smoothing. Output starts at observation period. */
function ema(xs: number[], period: number) {
  const k = 2 / (period + 1),
    a = [mean(xs.slice(0, period))]
  for (const x of xs.slice(period)) a.push(a.at(-1)! * (1 - k) + x * k)
  return a
}
export function wilderRSI(xs: number[], period = 14) {
  if (xs.length <= period || period < 1) return null
  let up = 0,
    down = 0
  for (let i = 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1]
    const n = Math.min(i, period)
    up = (up * (n - 1) + Math.max(d, 0)) / n
    down = (down * (n - 1) + Math.max(-d, 0)) / n
  }
  return up + down === 0 ? null : (100 * up) / (up + down)
}
export function technical(points: Point[]) {
  const xs = points.map((x) => x[1])
  if (xs.length < 200 || xs.some((n) => !Number.isFinite(n) || n <= 0)) throw Error('价格样本不足或无效')
  const fast = ema(xs, 12).slice(14)
  const dif = ema(xs, 26).map((v, i) => fast[i] - v)
  const dea = ema(dif, 9)
  const gap = (n: number) => dif.at(-n)! - dea.at(-n)!
  const macd =
    gap(1) > 0
      ? gap(2) <= 0
        ? '当日金叉'
        : '快线在上'
      : gap(1) < 0
        ? gap(2) >= 0
          ? '当日死叉'
          : '快线在下'
        : '两线重合'
  const rsi = wilderRSI(xs)
  const zone = rsi === null ? '无变动' : rsi > 70 ? '超买' : rsi < 30 ? '超卖' : '中间区间'
  const sma200 = mean(xs.slice(-200)),
    sma50 = mean(xs.slice(-50))
  const trend = xs.at(-1)! > sma200 ? '高于200 日线' : xs.at(-1)! < sma200 ? '低于200 日线' : '持平'
  return { macd, rsi, zone, sma200, sma50, trend, dif: dif.at(-1)!, dea: dea.at(-1)! }
}
export const macdSignals = ['当日金叉', '快线在上', '当日死叉', '快线在下', '两线重合', '数据待更新']
export const refs = {
  rsi: 'https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/rsi',
  sma: 'https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/sma',
  macd: 'https://www.fidelity.com/learning-center/trading-investing/technical-analysis/technical-indicator-guide/macd',
  dividend:
    'https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/indices/detail/files/zh_CN/H30269_Index_Methodology_cn.pdf',
  gold: 'https://www.gold.org/goldhub/tools/gold-return-attribution-model',
  fed: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
  ny: 'https://www.newyorkfed.org/markets/reference-rates/effr',
  real: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_real_yield_curve',
  sge: 'https://www.sge.com.cn/sjzx/mrhqsj',
}
