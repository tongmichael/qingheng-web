import { isIndex, type Asset, type Pool, type Quote, type Benchmark } from '../core/types'
import { quotes, getIndex, getStock, ticker, priceOnly, stockRE } from './providers/sources'
import type { IndustrySnapshot } from '../core/industry-value'
import closeBook from './data/close-book.json'
import { publicRating } from '../core/research'
import { yearChange } from '../core/research'
import saved from './data/snapshot.json'
import shanghai from './data/shanghai.json'
export const seed = { ...saved, benchmark: shanghai } as unknown as Pool
export { stockRE }
// The published close archive is read separately from fallback quotes. No fallback flag is cleared.
export const archiveDate = seed.benchmark.date
export const archiveBook = new Map(
  (closeBook as unknown as IndustrySnapshot[]).map((row) => [row.code, publicRating(row, archiveDate)]),
)
export function snapshot(): Pool {
  return {
    benchmark: { ...seed.benchmark, fallback: true },
    rows: seed.rows.map((o) => ({ ...o, fallback: true })),
    funds: seed.funds.map((o) => ({ ...o, fund: true, fallback: true })),
    at: 0,
  }
}
function trim(x: Asset): Asset {
  return {
    ...x,
    ytd: yearChange(x),
    series: x.series.slice(-241),
    pes: x.pes.filter((_, i, a) => a.length < 250 || i % 5 === 0 || i === a.length - 1),
    reports: x.reports?.slice(0, 10),
  }
}
export async function fetchStock(code: string) {
  if (!stockRE.test(code)) throw Error('请输入有效的 A 股代码')
  const id = ticker(code)
  return trim(
    await getStock(
      code,
      (await quotes([id]))[id],
      seed.rows.find((x) => x.code === code && !isIndex(x)),
    ),
  )
}
export async function fetchPool(): Promise<Pool> {
  const pool = snapshot()
  const ids = pool.rows.map((o) => (isIndex(o) ? 'sh' + o.code : ticker(o.code)))
  const qt: Record<string, Quote> = await quotes([
    'sh000001',
    ...ids,
    ...pool.funds.map((x) => 'sh' + x.code),
  ]).catch(() => ({}))
  let i = 0
  async function work() {
    while (i < pool.rows.length) {
      const n = i++,
        o = pool.rows[n],
        q = qt[ids[n]]
      try {
        const x = isIndex(o)
          ? await getIndex(o, q).catch((e) => {
              if (!q) throw e
              return priceOnly(o, q)
            })
          : await getStock(o.code, q, o)
        if (x.date >= o.date) pool.rows[n] = trim(x)
      } catch {
        /* 单只失败时保留标注过的历史快照 */
      }
    }
  }
  const benchmark = qt.sh000001
  await Promise.all([
    work(),
    work(),
    work(),
    work(),
    benchmark
      ? priceOnly<Benchmark>(pool.benchmark, benchmark)
          .then((x) => {
            pool.benchmark = x
          })
          .catch(() => {})
      : undefined,
  ])
  pool.funds = pool.funds.map((o) => {
    const q = qt['sh' + o.code]
    return q && q.date >= o.date ? { ...q, fund: true, fallback: false } : o
  })
  pool.at = Date.now()
  return pool
}
