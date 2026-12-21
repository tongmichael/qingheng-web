import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { industryValue } from '../../packages/core/industry-value.ts'
import { priceLabel, ratingTags } from '../../packages/core/rating-tags.ts'
import { technologyStudy, techComparison, researchScores } from '../../packages/core/tech-dcf.ts'
const root = process.argv[2] || 'work/tech'
const read = (k) => JSON.parse(readFileSync(join(root, k + '.json'), 'utf8'))
const sample = read('sample')
const calendar = read('calendar')
  .map((a) => a[0])
  .filter((d) => d <= '2026-12-18')
if (new Set(sample.map((x) => x.code)).size !== 240 || calendar.at(-1) !== '2026-12-18')
  throw Error('sample or cutoff')
const months = calendar.flatMap((d, i) =>
  calendar[i + 1] && d >= '2021' && d.slice(0, 7) !== calendar[i + 1].slice(0, 7) ? [i] : [],
)
const horizons = [21, 63, 126, 252, 504]
const out = [],
  examples = [],
  counts = {
    daily: 0,
    months: months.length,
    stocks: sample.length,
    missing: 0,
    blocked: 0,
    total: 0,
    states: {},
    old: 0,
    dcf: 0,
    paired: 0,
    oldReports: 0,
    loss: 0,
    lossSolved: 0,
    lossWithoutRatingSolved: 0,
    delist: 0,
  }
const asReported = (rows) => rows.map(([d, n, u, ...v]) => [d, n, n, ...v])
for (const x of sample) {
  const { code, sector, bucket } = x,
    rows = read('d' + code).filter((r) => r[0] <= calendar.at(-1))
  const f = { code, income: read('i' + code), cash: read('c' + code), balance: read('b' + code) }
  const original = {
    code,
    income: asReported(f.income),
    cash: asReported(f.cash),
    balance: asReported(f.balance),
  }
  counts.daily += rows.length
  const monthLast = new Map(),
    ix = new Map(),
    wealth = []
  for (let i = 0; i < rows.length; i++) {
    const [date, p, r, pe, pb, pcf, ps] = rows[i]
    if (
      (i && date <= rows[i - 1][0]) ||
      (!Number.isFinite(r) && date >= '2021') ||
      r <= -100 ||
      !(p > 0)
    )
      throw Error(code + ' ' + date)
    wealth.push((wealth.at(-1) ?? 1) * (1 + (r ?? 0) / 100))
    ix.set(date, i)
    monthLast.set(date.slice(0, 7), [date, pe, pb, pcf, ps])
  }
  const history = [...monthLast.values()]
  function calculate(date) {
    const a = rows[ix.get(date)]
    if (!a) return null
    const [, close, , pe, pb, pcf, ps, marketCap] = a
    const snap = {
      code,
      sector,
      date,
      close,
      current: [date, pe, pb, pcf, ps],
      history: history.filter((r) => r[0].slice(0, 7) < date.slice(0, 7)).slice(-36),
    }
    const v = industryValue(snap, date)
    const input = { code, sector, date, marketCap, ps }
    const t = technologyStudy(input, f, date)
    const alt = technologyStudy(input, original, date)
    const comp = techComparison(t, v.score),
      loose = techComparison(alt, v.score)
    const action = (tech) =>
      ratingTags(v, {
        code,
        asOf: date,
        sector,
        holding: false,
        tradeRisk: 'pass',
        fundamentals: 'pass',
        tech,
      }).action
    return { v, t, comp, loose, action: action(t), noticeAction: action(alt) }
  }
  if (['002384', '688981', '300615'].includes(code)) {
    let a = calculate('2026-12-18')
    if (a)
      examples.push({
        code,
        name: x.name,
        sector,
        valuation: priceLabel(a.v),
        relative: a.v.score,
        tech: a.t,
        comparison: a.comp,
      })
  }
  for (const i of months) {
    const date = calendar[i],
      a = calculate(date)
    if (!a) {
      counts.missing++
      continue
    }
    const { v, t, comp, loose } = a
    counts.total++
    if (v.score !== null) counts.old++
    const state = t.available ? t.implied.state : t.reason
    counts.states[state] = (counts.states[state] ?? 0) + 1
    if (t.available) {
      if (t.implied.state === 'solved') counts.dcf++
      if (t.profit <= 0) {
        counts.loss++
        if (t.implied.state === 'solved') {
          counts.lossSolved++
          if (v.score === null) counts.lossWithoutRatingSolved++
        }
      }
      if (t.warnings.includes('可验证报表较旧')) counts.oldReports++
    }
    if (comp) counts.paired++
    const entry = ix.get(calendar[i + 1])
    if (entry === undefined || Math.abs(rows[entry][2]) >= (/^(30|68)/.test(code) ? 19.5 : 9.5)) {
      counts.blocked++
      continue
    }
    const ret = {},
      alt = {}
    for (const h of horizons) {
      let exit = i + 1 + h
      if (!calendar[exit]) continue
      const delisted = calendar[exit] > rows.at(-1)[0] && x.name.includes('退')
      while (!ix.has(calendar[exit]) && exit > i + 1) exit--
      const marked = 100 * (((wealth[ix.get(calendar[exit])] / wealth[entry]) * 0.9985) / 1.0015 - 1)
      if (delisted) counts.delist++
      ret[h] = delisted ? -100 : marked
      alt[h] = marked
    }
    out.push({
      date,
      code,
      sector,
      bucket,
      relative: v.score,
      tag: priceLabel(v).price,
      condition: priceLabel(v).condition,
      state,
      reverse: t.available ? t.pressureScore : null,
      implied: t.available && t.implied.growthPct !== null ? -t.implied.growthPct : null,
      quality: comp?.quality ?? null,
      ...researchScores(v.score,t),
      flagged:t.available?t.quality?.flag:null,
      stress:t.available?t.stress:null,
      qualityScore:t.available?t.quality?.score:null,
      fusion: comp?.score ?? null,
      noticeOnly: loose?.score ?? null,
      profile: t.available ? t.profile : null,
      loss: t.available ? t.profit <= 0 : null,
      timing: t.available ? Math.round((Date.parse(date) - Date.parse(t.period)) / 86400000) : null,
      compare: t.available && t.gapPp !== null ? t.gapPp : null,
      action: a.action,
      noticeAction: a.noticeAction,
      ret,
      alt,
    })
  }
}
writeFileSync(join(root, 'panel.json'), JSON.stringify({ counts, sample, horizons, out, examples }))
console.log(counts)
