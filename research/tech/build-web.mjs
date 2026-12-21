import { readFileSync as read, writeFileSync, mkdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const path = (n) => new URL(n, import.meta.url)
const d = JSON.parse(read(path('evidence.json'), 'utf8'))
const output = path('../../apps/web/public/tech-lab/')
mkdirSync(output, { recursive: true })
const core = stripTypeScriptTypes(read(path('../../packages/core/tech-dcf.ts'), 'utf8')).replace(
  /^export /gm,
  '',
)
const report = {}
for (const [key, group] of Object.entries(d.metrics)) {
  report[key] = {}
  for (const [h, m] of Object.entries(group)) {
    report[key][h] = {}
    report[key][h].tags = m.tags
    for (const k of ['base', 'reverse', 'fusion']) {
      const { diff, ic, n, months, topWin, spreadCI } = m[k]
      report[key][h][k] = { diff, ic, n, months, topWin, spreadCI }
    }
  }
}
const comparison = JSON.parse(read(path('comparison.json'), 'utf8'))
const qualityStudy = d.horizons.map((h) => {
  const x = comparison['全部' + h]
  return [
    h,
    x.relative.n,
    ...['relative', 'qualityOnly', 'riskOnly', 'dcfOnly', 'candidate'].map((k) => x[k].diff.toFixed(2)),
  ]
})
const data = JSON.stringify({
  qualityStudy,
  report,
  examples: d.examples,
  counts: d.counts,
  loss: d.metrics.all[252].lossPressure,
}).replaceAll('<', '\\u003c')
const html = read(path('lab.template.html'), 'utf8')
  .replace('/*CORE*/', () => core.replace(/[ \t]+$/gm, ''))
  .replace('/*DATA*/', () => data)
writeFileSync(new URL('index.html', output), html)
