import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = process.argv[2] || 'work/tech'
const { counts, sample, horizons, out, examples } = JSON.parse(
  readFileSync(join(root, 'panel.json'), 'utf8'),
)
const sum = (a) => a.reduce((s, n) => s + n, 0)
const mean = (a) => (a.length ? sum(a) / a.length : null)
const med = (a) => {
  let b = a.slice().sort((x, y) => x - y)
  return b.length ? (b[Math.floor((b.length - 1) / 2)] + b[Math.floor(b.length / 2)]) / 2 : null
}
const pct = (a) => (a.length ? 100 * mean(a.map((t) => +t)) : null)
const group = (a, k) => Object.values(Object.groupBy(a, (r) => r[k]))
const rank = (xs) => {
  const ids = xs.map((_, i) => i).sort((i, j) => xs[i] - xs[j]),
    r = []
  for (let i = 0; i < xs.length;) {
    let j = i + 1
    while (j < xs.length && xs[ids[i]] === xs[ids[j]]) j++
    for (let k = i; k < j; k++) r[ids[k]] = (i + j - 1) / 2
    i = j
  }
  return r
}
const spearman = (x, y) => {
  const a = rank(x),
    b = rank(y),
    m = (x.length - 1) / 2
  let s = 0,
    t = 0,
    u = 0
  a.forEach((v, i) => {
    s += (v - m) * (b[i] - m)
    t += (v - m) ** 2
    u += (b[i] - m) ** 2
  })
  return t * u > 0 ? s / Math.sqrt(t * u) : null
}
// Newey-West / Bartlett, descriptive normal interval on monthly overlapping spreads.
function hac(xs, h) {
  const m = mean(xs),
    n = xs.length,
    a = xs.map((x) => x - m)
  const lag = Math.min(n - 1, Math.ceil(h / 20) - 1)
  let v = sum(a.map((x) => x * x))
  for (let j = 1; j <= lag; j++) v += 2 * (1 - j / (lag + 1)) * sum(a.slice(j).map((x, i) => x * a[i]))
  const d = (1.96 * Math.sqrt(Math.max(0, v))) / n
  return [m - d, m + d]
}
function test(input, h, k = 'score', mode = 'ret', min = 5) {
  const obs = input.filter((r) => Number.isFinite(r[k]) && Number.isFinite(r[mode][h]))
  const z = []
  for (const a of group(obs, 'date')) {
    if (a.length < min) continue
    const y = (r) => r[mode][h]
    const byScore = a.slice().sort((x, y) => x[k] - y[k] || x.code.localeCompare(y.code))
    const ic = spearman(
      a.map((x) => x[k]),
      a.map(y),
    )
    if (ic == null) continue
    const part = (i) =>
      byScore.slice(Math.round((a.length * i) / 5), Math.round((a.length * (i + 1)) / 5))
    const q = Array.from({ length: 5 }, (_, i) => mean(part(i).map(y)))
    const mid = mean(a.map(y)),
      top = part(4)
    z.push({
      d: a[0].date,
      n: a.length,
      q,
      ic,
      mid,
      diff: q[4] - q[0],
      edge: q[4] - mid,
      win: pct(top.map((r) => y(r) > 0)),
      beat: pct(top.map((r) => y(r) > mid)),
    })
  }
  if (!z.length) return null
  z.sort((a, b) => a.d.localeCompare(b.d))
  const avg = (k) => mean(z.map((r) => r[k]))
  const ds = z.map((r) => r.diff)
  return {
    months: z.length,
    n: sum(z.map((r) => r.n)),
    from: z[0].d,
    to: z.at(-1).d,
    ic: avg('ic'),
    q: [0, 1, 2, 3, 4].map((i) => mean(z.map((r) => r.q[i]))),
    mid: avg('mid'),
    diff: avg('diff'),
    spreadCI: hac(ds, h),
    median: med(ds),
    edge: avg('edge'),
    positive: pct(ds.map((x) => x > 0)),
    topWin: avg('win'),
    topBeat: avg('beat'),
    yearly: Object.entries(Object.groupBy(z, (r) => r.d.slice(0, 4))).map(([year, a]) => [
      year,
      a.length,
      mean(a.map((r) => r.diff)),
      mean(a.map((r) => r.ic)),
    ]),
  }
}
function byTag(a, h, k) {
  const samples = group(
    a.filter((v) => v.relative !== null && v.ret[h] != null),
    'date',
  )
  const rows = samples.flatMap((b) => {
    const m = mean(b.map((v) => v.ret[h]))
    return b.map((r) => ({ key: r[k], ret: r.ret[h], excess: r.ret[h] - m, code: r.code, date: r.date }))
  })
  return group(rows, 'key').map((b) => ({
    tag: b[0].key,
    n: b.length,
    stocks: new Set(b.map((x) => x.code)).size,
    months: new Set(b.map((x) => x.date)).size,
    mean: mean(b.map((r) => r.ret)),
    median: med(b.map((r) => r.ret)),
    edge: mean(b.map((r) => r.excess)),
    positive: pct(b.map((r) => r.ret > 0)),
    beat: pct(b.map((r) => r.excess > 0)),
  }))
}
function analysis(input, h) {
  const loss = input.filter((x) => x.loss === true && x.reverse !== null)
  const pair = input.filter((x) => x.fusion !== null)
  const both = pair.filter((x) => x.noticeOnly !== null)
  return {
    base: test(pair, h, 'relative'),
    lossPressure: test(loss, h, 'reverse'),
    lossGrowth: test(loss, h, 'implied'),
    reverse: test(pair, h, 'reverse'),
    fusion: test(pair, h, 'fusion'),
    growth: test(pair, h, 'implied'),
    quality: test(pair, h, 'quality'),
    alt: test(pair, h, 'fusion', 'alt'),
    baseFull: test(input, h, 'relative'),
    noticeIntersection: test(both, h, 'noticeOnly'),
    strictIntersection: test(both, h, 'fusion'),
    late: test(
      pair.filter((x) => x.date >= '2024'),
      h,
      'fusion',
    ),
    lateBase: test(
      pair.filter((x) => x.date >= '2024'),
      h,
      'relative',
    ),
    tags: byTag(input, h, 'tag'),
    actions: byTag(input, h, 'action'),
    noticeActions: byTag(input, h, 'noticeAction'),
  }
}
const metrics = {}
for (const [k, a] of Object.entries({
  primary: out.filter((r) => r.bucket === 'primary'),
  check: out.filter((r) => r.bucket === 'check'),
  all: out,
})) {
  metrics[k] = {}
  for (const h of horizons) metrics[k][h] = analysis(a, h)
}
const sectors = Object.entries(Object.groupBy(out, (r) => r.sector)).map(([name, rows]) => ({
  name,
  stats: horizons.map((h) => {
    const a = rows.filter((r) => r.fusion !== null)
    const b = test(a, h, 'relative'),
      f = test(a, h, 'fusion')
    return { h, n: b?.n, base: b?.diff, fusion: f?.diff, baseIC: b?.ic, fusionIC: f?.ic }
  }),
}))
for (const k of ['primary', 'check', 'all']) {
  console.log(k)
  console.table(
    horizons.map((h) => {
      const m = metrics[k][h],
        a = m.fusion
      return {
        h,
        n: a?.n,
        relative: m.base?.diff?.toFixed(2),
        reverse: m.reverse?.diff?.toFixed(2),
        combined: a?.diff?.toFixed(2),
        ICbase: m.base?.ic?.toFixed(3),
        IC: a?.ic?.toFixed(3),
        top: a?.q[4].toFixed(2),
        bottom: a?.q[0].toFixed(2),
        buy: m.actions.find((x) => x.tag === '可考虑买入')?.n,
      }
    }),
  )
}
const data = {
  counts,
  horizons,
  codes: sample.map((x) => [x.code, x.sector, x.bucket]),
  metrics,
  sectors,
  examples: examples.map(({ code, name, sector, relative, tech, valuation, comparison }) => ({
    code,
    name,
    sector,
    relative,
    tag: valuation.price,
    condition: valuation.condition,
    tech: tech.available
      ? {
          asOf: tech.asOf,
          period: tech.period,
          profile: tech.profile,
          stage: tech.stage,
          scenarios: tech.scenarios,
          anchor: tech.benchmarkGrowthPct,
          margin: tech.params.endMargin,
          warnings: tech.warnings,
          comparison,
        }
      : null,
  })),
}
writeFileSync(
  new URL('evidence.json', import.meta.url),
  JSON.stringify(data, (k, v) => (typeof v === 'number' ? Number(v.toFixed(5)) : v), 1) + '\n',
)
