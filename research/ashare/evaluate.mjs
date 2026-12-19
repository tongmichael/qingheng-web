// Aggregate cross-sectional tests. Evaluates original frozen signals without re-fitting.
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { join } from 'node:path'
import { sectors } from '../../packages/core/industry-value.ts'
const dir = process.argv[2] || 'work/data'
const { info, out, audit } = JSON.parse(read(join(dir, 'panel.json'), 'utf8'))
const days = JSON.parse(read(join(dir, 'd601398.json'), 'utf8')).map((r) => r[0])
const first = days.findIndex((d) => d >= '2024-01-01')
const ix = new Map(days.map((d, i) => [d, i]))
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
const metrics = {}
const bank = out.filter((r) => r.industry === '银行')
for (const h of info.periods) {
  const pair = out.filter((r) => r.score != null && r.old != null)
  const bp = bank.filter((r) => r.score != null && r.old != null)
  const pe = out.filter((r) => r.score != null && r.peOnly != null)
  const eligible = out.filter((r) => r.score != null && r.ret[h] != null)
  const s = group(eligible, 'date')
    .map((a) =>
      mean(
        group(a, 'industry')
          .filter((x) => x.length >= 5)
          .map((x) =>
            spearman(
              x.map((r) => r.score),
              x.map((r) => r.ret[h]),
            ),
          )
          .filter(Number.isFinite),
      ),
    )
    .filter(Number.isFinite)
  metrics[h] = {
    all: test(out, h),
    early: test(
      out.filter((r) => ix.get(r.date) + 1 + h < first),
      h,
    ),
    late: test(
      out.filter((r) => r.date >= '2024'),
      h,
    ),
    within: mean(s),
    clean: test(
      out.filter((r) => r.flag === 'ok'),
      h,
    ),
    old: test(out, h, 'old'),
    pairedOld: test(pair, h, 'old'),
    pairedNew: test(pair, h),
    pe: test(pe, h, 'peOnly'),
    vsPe: test(pe, h),
    bank: test(bank, h),
    creditOff: test(bank, h, 'noCredit'),
    bankPB: test(
      bank.filter((x) => x.score !== null),
      h,
      'pbOnly',
    ),
    bo: test(bp, h, 'old'),
    bn: test(bp, h),
    alt: test(out, h, 'score', 'alt'),
    bankLate: test(
      bank.filter((x) => x.date >= '2024'),
      h,
    ),
    support: test(out, h, 'support'),
    sameBase: test(
      out.filter((r) => r.support != null),
      h,
    ),
    supportLate: test(
      out.filter((r) => r.date >= '2024'),
      h,
      'support',
    ),
    supportBank: test(bank, h, 'support'),
    supportBankLate: test(
      bank.filter((r) => r.date >= '2024'),
      h,
      'support',
    ),
    supportAlt: test(out, h, 'support', 'alt'),
  }
}
const industry = sectors.map(([name, weights, sub, why]) => {
  const a = out.filter((x) => x.industry === name)
  return {
    name,
    weights,
    why,
    sub,
    count: new Set(a.map((x) => x.code)).size,
    tests: info.periods.map((h) => test(a, h)),
    support: info.periods.map((h) => test(a, h, 'support')),
  }
})
const tags = {}
for (const h of info.periods) {
  const grouped = group(
    out.filter((r) => r.score != null && r.ret[h] != null),
    'date',
  )
  const observations = grouped.flatMap((a) => {
    const m = mean(a.map((r) => r.ret[h]))
    return a.map((r) => ({ tag: r.tag, ret: r.ret[h], edge: r.ret[h] - m }))
  })
  tags[h] = group(observations, 'tag').map((a) => ({
    tag: a[0].tag,
    n: a.length,
    positive: pct(a.map((r) => r.ret > 0)),
    beat: pct(a.map((r) => r.edge > 0)),
    mean: mean(a.map((r) => r.ret)),
    median: med(a.map((r) => r.ret)),
  }))
}
const summary = { info, metrics, industry, audit, tags }
write(
  join(dir, 'summary.json'),
  JSON.stringify(summary, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v), 2),
)
console.table(
  Object.entries(metrics).map(([h, z]) => ({
    h,
    n: z.all.n,
    months: z.all.months,
    ic: z.all.ic,
    spread: z.all.diff,
    q1: z.all.q[0],
    q5: z.all.q[4],
    ci: z.all.spreadCI.map((v) => v.toFixed(1)).join('~'),
    positive: z.all.positive,
    within: z.within,
  })),
)
for (const k of Object.keys(metrics[63]))
  console.log(
    k,
    ...info.periods.map((h) =>
      [metrics[h][k]?.diff?.toFixed(2), metrics[h][k]?.ic?.toFixed(3)].join('/'),
    ),
  )
const csv = (name, rows) =>
  write(
    join(dir, name + '.csv'),
    '\ufeff' +
      rows.map((r) => r.map((x) => (typeof x === 'number' ? +x.toFixed(5) : x)).join(',')).join('\n') +
      '\n',
  )
csv('sectors', [
  [
    '行业',
    '股票数',
    '交易日',
    '有效月',
    '股票月数',
    '平均秩相关',
    '最低组%',
    '第二组%',
    '第三组%',
    '第四组%',
    '最高组%',
    '高减低百分点',
    '高组胜低组月比例%',
  ],
  ...industry.flatMap((a) =>
    a.tests.map((t, i) => [
      a.name,
      a.count,
      info.periods[i],
      t?.months,
      t?.n,
      t?.ic,
      ...(t?.q ?? [null, null, null, null, null]),
      t?.diff,
      t?.positive,
    ]),
  ),
])
csv('model-comparison', [
  [
    '交易日',
    '试验',
    '起始信号',
    '末个信号',
    '月数',
    '股票月数',
    '平均秩相关',
    '最低组%',
    '第二组%',
    '第三组%',
    '第四组%',
    '最高组%',
    '差值百分点',
    '差值下界',
    '差值上界',
    '高胜低月比例%',
    '高组个股正收益率%',
    '高组个股胜均值比例%',
  ],
  ...info.periods.flatMap((h) =>
    Object.entries(metrics[h])
      .filter(([, a]) => a?.q)
      .map(([k, t]) => [
        h,
        k,
        t.from,
        t.to,
        t.months,
        t.n,
        t.ic,
        ...t.q,
        t.diff,
        ...t.spreadCI,
        t.positive,
        t.topWin,
        t.topBeat,
      ]),
  ),
])
