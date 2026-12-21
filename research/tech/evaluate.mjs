import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const root = process.argv[2] || 'work/tech'
const { counts, sample, horizons, out, examples } = JSON.parse(
  readFileSync(join(root, 'panel.json'), 'utf8'),
)
import { test, mean, med, pct, group } from './stats.mjs'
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
