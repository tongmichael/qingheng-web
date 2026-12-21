import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { statementStudy } from '../../packages/core/tech-dcf.ts'
import { normalizedYieldScore } from '../../packages/core/normalized-yield.ts'
const root = process.argv[2],
  read = (d, n) => JSON.parse(readFileSync(join(root, d, n + '.json'), 'utf8'))
const rows = [],
  sample = [],
  infos = [],
  peers = []
for (const bucket of ['data', 'holdout']) {
  const stocks = read(bucket, 'sample'),
    panel = read(bucket, 'panel')
  infos.push(panel.info)
  const by = Object.groupBy(panel.out, (x) => x.code)
  for (const { code, sector } of stocks) {
    const records = by[code],
      industry = records[0].industry
    sample.push([code, industry, sector, bucket])
    const needs = !['银行', '保险', '非银金融', '房地产'].includes(industry)
    const reports = needs
      ? {
          code,
          cash: read('finance05', 'c' + code),
          income: read('finance05', 'i' + code),
          balance: read('finance05', 'b' + code),
        }
      : null
    const daily = read(bucket, 'd' + code)
    const wealth = new Map()
    let w = 1
    for (const [d, , r] of daily) {
      w *= 1 + (r ?? 0) / 100
      wealth.set(Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)), w)
    }
    const ix = new Map(daily.map((r) => [r[0], r])),
      mon = new Map()
    for (const r of daily) mon.set(r[0].slice(0, 7), [r[0], r[3], r[4], r[5], r[6]])
    for (const [date] of mon.values()) {
      const cur = ix.get(date)
      if (!(cur[4] > 0)) continue
      peers.push({ date, industry, code, pb: cur[4] })
    }
    for (const x of records) {
      const { date, score, tag } = x
      if (!Number.isFinite(score)) continue
      const a = normalizedYieldScore(
        score,
        ix.get(date)[4],
        [...mon.values()].filter((r) => r[0].slice(0, 7) < date.slice(0, 7)).slice(-36),
        date,
      )
      const row = {
        code,
        date,
        industry,
        bucket,
        score,
        ret: x.ret,
        alt: x.alt,
        cheap: ['相对偏低', '显著偏低'].includes(tag),
        candidate: a?.score ?? score,
        hasYield: !!a,
        noCredit: x.noCredit,
        oldSupport: x.support,
      }
      const month = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7))
      const mom = wealth.get(month - 1) / wealth.get(month - 12) - 1
      row.trend = Number.isFinite(mom)
        ? 0.85 * score + 0.15 * Math.min(100, Math.max(0, 50 + 100 * mom))
        : score

      row.pb = ix.get(date)[4]
      const info = reports ? statementStudy(reports, date) : null
      if (info?.available && info.quality) {
        const q = info.quality
        const age = (Date.parse(date) - Date.parse(info.d)) / 86400000
        const bad = q.flag,
          blend = 0.85 * score + 0.15 * q.score
        const penalty = bad ? 15 : 0
        Object.assign(row, {
          age,
          bad,
          q: q.score,
          blend,
          penalty: Math.max(0, score - penalty),
          both: Math.max(0, blend - penalty),
          single: bad ? Math.max(0, score - penalty) : blend,
          fresh: age > 250 ? score : Math.max(0, blend - penalty),
          coverage: q.coverage,
          risks: q.risks,
          checks: q.checks,
        })
      }
      rows.push(row)
    }
  }
}
const groups = Object.groupBy(peers, (r) => r.date + r.industry)
for (const r of rows) {
  const g = groups[r.date + r.industry] ?? []
  const pct =
    g.length >= 5 && r.pb > 0
      ? (100 * (g.filter((x) => x.pb > r.pb).length + 0.5 * g.filter((x) => x.pb === r.pb).length)) /
        g.length
      : r.score
  r.peer = 0.8 * r.score + 0.2 * pct
}
if (new Set(sample.map((x) => x[0])).size !== 771) throw Error('sample changed')
console.log(infos, rows.length, rows.filter((x) => x.cheap).length)
writeFileSync(join(root, 'industry05.json'), JSON.stringify({ rows, sample, infos }))
