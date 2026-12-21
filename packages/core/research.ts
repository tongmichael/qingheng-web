import { plainValuation, buyAdvice, priceLabel } from './rating-tags'
import { technical } from './indicators'
import { type Asset, type Benchmark } from './types'
import { industryValue, type IndustrySnapshot, type IndustryValue } from './industry-value'
import { isIndex } from './types'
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
export const age = (date?: string, now = Date.now()) =>
  date && Number.isFinite(Date.parse(date)) ? (now - Date.parse(date)) / 86400000 : Infinity

// One exchange date for the entire pool. Never derive this from a user's watchlist.
export function completedDay(b: Benchmark) {
  const q = b.quote
  if (!q || b.fallback || q.fallback || q.date !== b.date || q.code !== '000001') return null
  if (/^(1[5-9]|2[0-3]):[0-5]\d$/.test(q.time)) return b.date
  return b.series.findLast(([d]) => d < b.date)?.[0] ?? null
}
export type Rating = IndustryValue & { close: number | null; source?: IndustrySnapshot }
export function publicRating(s: IndustrySnapshot, asOf: string): Rating {
  return { ...industryValue(s, asOf), close: s.close, source: s }
}
function currentRating(o: Asset, asOf: string): Rating {
  const input = o.valuationRows?.find((row) => row.date === asOf && row.code === o.code)
  const q = o.quote
  const sameDay = q?.date === asOf
  // Intraday quotes may differ from the latest completed close. Never mix them.
  const valid =
    q &&
    !q.fallback &&
    q.code === o.code &&
    (sameDay
      ? /^(1[5-9]|2[0-3]):[0-5]\d$/.test(q.time) &&
        q.close === input?.close &&
        o.date === asOf &&
        o.close === q.close &&
        !o.quoteOnly
      : q.date > asOf && o.series.some(([d, p]) => d === asOf && p === input?.close))
  if (input && valid && !o.fallback && !isIndex(o)) return publicRating(input, asOf)
  const missing = publicRating(
    {
      code: o.code,
      sector: '',
      date: asOf,
      close: 0,
      current: [asOf, null, null, null, null],
      history: [],
    },
    asOf,
  )
  delete missing.source
  missing.close = null
  missing.tag = isIndex(o) ? '暂不适用' : '无法评估'
  missing.notes = [isIndex(o) ? '指数不套用个股估值公式。' : '未取得同一交易日的完整收盘数据。']
  return missing
}
export function evaluate(o: Asset, asOf: string, archived?: Rating) {
  const { dd, vol } = risk(o.series.slice(-241).map((r) => r[1]))
  const tech = technical(o.series.slice(-241))
  // An explicitly dated historical publication is independent of the displayed quote.
  const published = archived?.asOf === asOf && archived.code === o.code
  const rating = published ? archived : currentRating(o, asOf)
  const labels = priceLabel(rating)
  return {
    ...o,
    tech,
    priceStale: !!o.fallback || age(o.date) > 7,
    ytd: o.ytd ?? yearChange(o),
    dd,
    vol,
    ma: tech.sma200,
    rating,
    summary: plainValuation(o.name, rating, isIndex(o), age(rating.asOf) > 7),
    points: rating.score,
    advice: buyAdvice(labels, rating.score, isIndex(o), age(rating.asOf) > 7),
    labels,
    status: isIndex(o) ? '暂不适用' : (labels.price ?? '无法评估'),
    published,
  }
}
export type Analysis = ReturnType<typeof evaluate>
