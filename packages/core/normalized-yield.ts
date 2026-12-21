// 0.5 研究用，输入为已完成月末的 PB、滚动 PE。所有截止条件从信号日计算。
import type { Multiple } from './industry-value'
export function normalizedYieldScore(
  base: number | null,
  pb: number | null,
  history: readonly Multiple[],
  day: string,
) {
  if (
    base == null ||
    !Number.isFinite(base) ||
    base < 0 ||
    base > 100 ||
    pb == null ||
    !Number.isFinite(pb) ||
    pb <= 0
  )
    return null
  const month = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7)
  const valid = (d: string) =>
    /^\d{4}-\d\d-\d\d$/.test(d) &&
    Number.isFinite(Date.parse(d)) &&
    new Date(d).toISOString().slice(0, 10) === d
  if (!valid(day)) return null
  const book = new Map<number, Multiple>()
  for (const row of history) {
    const d = row[0],
      lag = month(day) - month(d)
    if (!valid(d) || lag < 1 || lag > 36) continue
    if (!book.has(lag) || book.get(lag)![0] < d) book.set(lag, row)
  }
  const returns: number[] = []
  for (const [, pe, b] of book.values())
    if (b != null && b > 0 && Number.isFinite(b) && pe != null && pe !== 0 && Number.isFinite(pe))
      returns.push(b / pe)
  if (returns.length < 18 || !book.has(1)) return null
  returns.sort((a, b) => a - b)
  const n = returns.length,
    roe = (returns[Math.floor((n - 1) / 2)] + returns[Math.floor(n / 2)]) / 2
  const yieldRate = Math.max(0, roe / pb)
  const normalized = (100 * yieldRate) / (yieldRate + 0.06)
  return { n, roe, yieldRate, normalized, score: 0.75 * base + 0.25 * normalized }
}
