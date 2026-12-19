import type { ReturnRow } from './types'
const mean = (a: number[]) => a.reduce((u, v) => u + v, 0) / a.length
export type Mode = 'hold' | 'trend' | 'dca'
// 按月末已知信号在下一交易日收盘调仓。交易成本按单边成交额扣减。
export function simulate(
  data: ReturnRow[],
  start: number,
  end: number,
  weight: number,
  mode: Mode,
  asset: 1 | 2,
  defensive: number | 'bond',
  cost: number,
  batches = 12,
  fromMonth = 1,
  cutoff?: string,
) {
  if (
    !Number.isInteger(batches) ||
    batches < 1 ||
    batches > 60 ||
    !Number.isFinite(weight) ||
    weight < 0 ||
    weight > 1 ||
    !Number.isFinite(cost) ||
    cost < 0 ||
    cost > 0.05 ||
    (defensive !== 'bond' && (!Number.isFinite(defensive) || defensive < 0 || defensive > 10))
  )
    throw Error('回测参数超出范围')
  let idx = data.findIndex((x) => +x[0].slice(0, 4) === start && +x[0].slice(5, 7) === fromMonth)
  if (idx < 201 || end < start || end > +data.at(-1)![0].slice(0, 4)) throw Error('日期范围不足')
  const eq = data.map((x) => x[asset])
  let levels = [1]
  for (let j = 1; j < eq.length; j++) levels.push(levels[j - 1] * eq[j])
  let cash = 1,
    a = 0,
    trades = 0,
    peak = 1,
    deep = 0,
    peakDay = data[idx - 1][0],
    fall: string[] = [],
    year = 0,
    prior = 1,
    years: [number, number][] = [],
    path: [string, number, number][] = [[peakDay, 1, 0]],
    months = 0
  for (let i = idx; i < data.length; i++) {
    let [day, , , bond] = data[i],
      y = +day.slice(0, 4)
    if (y > end || (cutoff && day.slice(0, 7) >= cutoff)) break
    if (y !== year) {
      prior = a + cash
      year = y
      years.push([y, 0])
    }
    a *= eq[i]
    cash *= defensive === 'bond' ? bond : (1 + defensive / 100) ** (1 / 242)
    if (day.slice(0, 7) !== data[i - 1][0].slice(0, 7)) {
      let t = null
      if (mode === 'trend') {
        const target = levels[i - 1] >= mean(levels.slice(i - 200, i)) ? weight : 0
        if (a > 0 !== target > 0 || months % 12 === 0) t = target
      } else if (mode === 'dca' && months < batches) t = (weight * (months + 1)) / batches
      else if (months % 12 === 0) t = weight
      if (t !== null) {
        // 成交后的目标仓位需按扣费后的净值计算。
        const gap = (a + cash) * t - a
        const delta = Math.min(gap / (1 + Math.sign(gap) * cost * t), cash / (1 + cost))
        if (Math.abs(delta) > 1e-9) {
          a += delta
          cash -= delta + Math.abs(delta) * cost
          trades++
        }
      }
      months++
    }
    const n = a + cash
    if (n > peak) {
      peak = n
      peakDay = day
    }
    if (n / peak - 1 < deep) {
      deep = n / peak - 1
      fall = [peakDay, day]
    }
    path.push([day, n, n / peak - 1])
    years.at(-1)![1] = n / prior - 1
  }
  let span = (Date.parse(path.at(-1)![0]) - Date.parse(path[0][0])) / 31557600000
  const nav = path.at(-1)![1]
  return { nav, cagr: nav ** (1 / span) - 1, dd: deep, fall, trades, path, years }
}
