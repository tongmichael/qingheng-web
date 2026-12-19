import type { GoldData } from './gold'
/** Align by common trading date, never by array offsets or forward filling.
 * Offshore CNH is an FX proxy; the remaining spread is NOT a spot premium.
 */
export function compareGold(series: GoldData['series'], sessions: number) {
  if (!Number.isInteger(sessions) || sessions < 1) return null
  const data = [series.au, series.xau, series.cnh, series.etf].map((rows) => new Map(rows))
  const common = series.au.map((p) => p[0]).filter((d) => data.every((s) => s.has(d)))
  const to = common.at(-1),
    from = common.at(-1 - sessions)
  if (!from || !to) return null
  const [domestic, global, fx, etf] = data.map((s) => s.get(to)! / s.get(from)!)
  if (![domestic, global, fx, etf].every((n) => Number.isFinite(n) && n > 0)) return null
  const proxy = global * fx
  return {
    from,
    to,
    domestic: (domestic - 1) * 100,
    global: (global - 1) * 100,
    fx: (fx - 1) * 100,
    proxy: (proxy - 1) * 100,
    delta: (domestic - proxy) * 100,
    etf: (etf - 1) * 100,
    tracking: (etf - domestic) * 100,
  }
}
