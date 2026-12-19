import type { ReturnRow } from '../core/types'
import { fetchURL } from './providers/transport'
type Row = [string, string, string, ...unknown[]]
// Only extend an anchored sample when raw and adjusted closes cover identical dates.
// The Tencent ETF series uses additive cash adjustments. Reject unexplained jumps.
export function supplemental(raw: Row[], adj: Row[], anchor: string, lastDay: string) {
  const n = raw.findIndex((r) => r[0] === anchor)
  if (n < 0 || adj.length !== raw.length) throw Error('缺少共同基准日')
  const rows: [string, number][] = []
  for (let i = n + 1; i < raw.length; i++) {
    const day = raw[i][0]
    if (day > lastDay) break
    if (
      day <= raw[i - 1][0] ||
      day !== adj[i][0] ||
      raw[i - 1][0] !== adj[i - 1][0] ||
      !/^\d{4}-\d\d-\d\d$/.test(day)
    )
      throw Error('日期不匹配')
    const prior = +raw[i - 1][2],
      close = +raw[i][2]
    const dividend = Math.round((prior - +adj[i - 1][2] - close + +adj[i][2]) * 10000) / 10000
    const ret = (close + dividend) / prior
    if (!(prior > 0 && close > 0 && dividend >= 0 && dividend / prior < 0.15 && ret > 0.8 && ret < 1.2))
      throw Error('异常价格或复权值')
    rows.push([day, ret])
  }
  return rows
}
async function get(code: string, adjusted: boolean) {
  const key = 'sh' + code
  const payload = JSON.parse(
    await fetchURL(
      'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=' +
        key +
        ',day,,,640,' +
        (adjusted ? 'qfq' : ''),
    ),
  ).data[key]
  return payload[adjusted ? 'qfqday' : 'day'] as Row[]
}
export async function extendHistory(base: ReturnRow[]) {
  const anchor = base.at(-1)![0],
    cutoff = new Date(Date.now() - 7 * 3600000).toISOString().slice(0, 10)
  const series = await Promise.all(
    ['510300', '510880', '511010'].map(async (code) => {
      const [raw, adj] = await Promise.all([get(code, false), get(code, true)])
      return supplemental(raw, adj, anchor, cutoff)
    }),
  )
  const result = base.slice()
  const n = Math.min(...series.map((s) => s.length))
  for (let i = 0; i < n; i++) {
    const [date, x] = series[0][i]
    if (series.some((s) => s[i][0] !== date)) break
    result.push([date, x, series[1][i][1], series[2][i][1]])
  }
  return result
}
