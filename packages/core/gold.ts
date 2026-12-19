import type { Point } from './types'
import { technical } from './indicators'
export const markets = {
  au: { id: '118.AU9999', name: '国内现货', label: '上金所 Au99.99', unit: '元 / 克', digits: 2 },
  xau: { id: '122.XAU', name: '国际现货', label: '伦敦金 XAU/USD', unit: '美元 / 盎司', digits: 2 },
  etf: { id: '1.518880', name: '黄金 ETF', label: '华安黄金 ETF · 518880', unit: '元 / 份', digits: 3 },
  usd: { id: '100.UDI', name: '美元指数' },
  cnh: { id: '133.USDCNH', name: '美元兑离岸人民币' },
} as const
export type Metal = 'au' | 'xau' | 'etf'
export type SymbolKey = keyof typeof markets
export type Tick = { value: number; previous?: number; time: string; source?: string }
export type Rate = { date: string; low: number; high: number; eff: number }
export type GoldData = {
  series: Record<SymbolKey, Point[]>
  quotes: Partial<Record<Metal, Tick>>
  barSources?: Partial<Record<SymbolKey, string>>
  rates: Rate[]
  real: Point[]
  failed: string[]
  at: number
}
export const decisions = [
  '2026-01-28',
  '2026-03-18',
  '2026-04-29',
  '2026-06-17',
  '2026-07-29',
  '2026-09-16',
  '2026-10-28',
  '2026-12-09',
  '2027-01-27',
  '2027-03-17',
  '2027-04-28',
  '2027-06-09',
  '2027-07-28',
  '2027-09-15',
  '2027-11-17',
  '2028-01-26',
]
// NY Fed target ranges are effective dates, not announcement dates.
// Require the meeting day's range and the next published business day.
export function policy(rates: Rate[], now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10)
  const latest = rates.at(-1)!
  const meeting = decisions.findLast((d) => d <= today)
  const next = decisions.find((d) => d > today)
  const before = rates.find((r) => r.date === meeting)
  const after = rates.find((r) => meeting && r.date > meeting)
  const confirmed =
    before &&
    after &&
    Date.parse(after.date) - Date.parse(before.date) <= 4 * 86400000 &&
    after.high === latest.high &&
    after.low === latest.low &&
    after.high - before.high === after.low - before.low
  const change = confirmed ? Math.round((after.high - before.high) * 100) : null
  const recent = now - Date.parse(latest.date) < 8 * 86400000
  const label = change == null ? '等待核验' : change > 0 ? '加息' : change < 0 ? '降息' : '维持不变'
  return { latest, meeting, next, change, recent, label, action: after?.date }
}
export function monthly(points: Point[]) {
  const map = new Map<string, Point>()
  for (const p of points) map.set(p[0].slice(0, 7), p)
  return [...map.values()]
}
export function move(points: Point[], steps: number) {
  const base = points.at(-1 - steps)?.[1]
  return base ? (points.at(-1)![1] / base - 1) * 100 : null
}
export function position(points: Point[], years: number) {
  const [last, close] = points.at(-1)!
  const cutoff = String(+last.slice(0, 4) - years) + last.slice(4)
  const rows = points.filter((v) => v[0] > cutoff)
  const vals = rows.map((x) => x[1])
  const min = Math.min(...vals),
    max = Math.max(...vals)
  const rank = (100 * vals.filter((v) => v <= close).length) / vals.length
  return {
    min,
    max,
    rank,
    highGap: 100 * (close / max - 1),
    count: vals.length,
    first: rows[0][0],
    last,
    close,
    range: max === min ? 50 : (100 * (close - min)) / (max - min),
    technical: technical(points),
  }
}
