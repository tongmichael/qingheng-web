import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, mean, med, pct, group, hac } from '../tech/stats.mjs'
const { rows, sample, infos } = JSON.parse(
  readFileSync(join(process.argv[2], 'industry05.json'), 'utf8'),
)
if (!Number.isFinite(rows[0].peer)) throw Error('rerun panel')
const f = rows.filter((x) => Number.isFinite(x.q))
const basic = ['score', 'candidate', 'trend', 'peer']
const full = [...basic, 'blend', 'penalty', 'both', 'single', 'fresh']
function study(a, h, keys = basic, mode = 'ret') {
  const by = group(
    a.filter((x) => x.ret[h] != null),
    'date',
  )
    .filter((x) => x.length >= 5)
    .sort((a, b) => a[0].date.localeCompare(b[0].date))
  const summary = {}
  const diffs = {}
  for (const k of keys) {
    const z = test(a, h, k, mode)
    if (!z) continue
    const top = [],
      ds = []
    for (const r of by) {
      const sorted = r.slice().sort((x, y) => x[k] - y[k] || x.code.localeCompare(y.code))
      const v = sorted.map((x) => x[mode][h]),
        m = med(v),
        best = v.slice(Math.round(0.8 * v.length))
      ds.push(mean(best) - mean(v.slice(0, Math.round(0.2 * v.length))))
      top.push(pct(best.map((x) => x > m)))
    }
    if (ds.length !== z.months) throw Error('constant months ' + k + ' ' + a[0].industry)
    diffs[k] = ds
    const delta = ds.map((x, i) => x - diffs.score[i])
    summary[k] = {
      n: z.n,
      months: z.months,
      diff: z.diff,
      ic: z.ic,
      topWin: z.topWin,
      aboveMedian: mean(top),
      topReturn: z.q[4],
      bottomReturn: z.q[0],
      ci: hac(delta, h),
      first: z.from,
      last: z.to,
    }
  }
  return summary
}
const windows = [21, 63, 126, 252, 504]
const results = {}
for (const [name, a, keys] of [
  ['全部', rows, basic],
  ['主样本', rows.filter((x) => x.bucket === 'data'), basic],
  ['复核', rows.filter((x) => x.bucket === 'holdout'), basic],
  ['早期', rows.filter((x) => x.date < '2023'), basic],
  ['后期', rows.filter((x) => x.date >= '2024'), basic],
  ['后期复核', rows.filter((x) => x.date >= '2024' && x.bucket === 'holdout'), basic],
  ['可核财报', f, full],
  ['新鲜', f.filter((x) => x.age <= 250), full],
  ['滞后', f.filter((x) => x.age > 250), full],
  ['财报复核', f.filter((x) => x.bucket === 'holdout'), full],
  ['科技', f.filter((x) => ['计算机', '电子', '通信'].includes(x.industry)), full],
]) {
  results[name] = {}
  for (const h of windows) results[name][h] = study(a, h, keys)
}
results.末价 = { 252: study(rows, 252, basic, 'alt') }
const sectors = group(rows, 'industry').map((a) => {
  const s = a[0].industry,
    c = a.filter((x) => Number.isFinite(x.q))
  return {
    s,
    n: sample.filter((z) => z[1] === s).length,
    all: study(a, 252),
    short: study(a, 63),
    fin: study(c, 252, full),
    finShort: study(c, 63, full),
  }
})
const traps = []
for (const h of [63, 252]) {
  const a = f.filter((x) => x.cheap && x.ret[h] != null)
  for (const bad of [true, false]) {
    const z = a.filter((x) => x.bad === bad)
    const matched = group(
      a.map((x) => ({ ...x, key: x.date + x.industry })),
      'key',
    ).filter((t) => t.some((x) => x.bad) && t.some((x) => !x.bad))
    traps.push({
      h,
      bad,
      n: z.length,
      quality: mean(z.map((x) => x.q)),
      loss: pct(z.map((x) => x.ret[h] <= -20)),
      ret: mean(z.map((x) => x.ret[h])),
      matched: matched.length,
      lossMatched: mean(
        matched.map((t) => pct(t.filter((x) => x.bad === bad).map((x) => x.ret[h] <= -20))),
      ),
    })
  }
}
const counts = {
  total: rows.length,
  quality: f.length,
  stale: f.filter((x) => x.age > 250).length,
  flagged: f.filter((x) => x.bad).length,
  yields: rows.filter((x) => x.hasYield).length,
}
const report = { infos, sample, counts, results, sectors, traps }
writeFileSync(
  new URL('evidence.json', import.meta.url),
  JSON.stringify(report, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v), 1) + '\n',
)
console.log(counts, traps)
for (const [name, res] of Object.entries(results))
  console.log(
    name,
    Object.entries(res[252])
      .map(([k, x]) => k + ':' + x.diff.toFixed(2) + '/' + x.ic.toFixed(3))
      .join(' '),
  )
console.log('wins', sectors.filter((x) => x.all.candidate?.diff > x.all.score?.diff).length)
