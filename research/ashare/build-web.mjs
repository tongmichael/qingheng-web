import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = process.argv[2] || 'work'
const db = ['data', 'holdout', 'newbanks'].map((d) =>
  JSON.parse(readFileSync(join(root, d, 'summary.json'), 'utf8')),
)
const keys = ['all', 'bank', 'supportBank', 'bankLate', 'supportBankLate']
const data = db.map(({ metrics, info, industry, tags, audit }, i) => ({
  info,
  metrics: Object.fromEntries(
    info.periods.map((h) => [h, Object.fromEntries(keys.map((k) => [k, metrics[h][k]]))]),
  ),
  industry:
    i === 0
      ? industry.map((x) => ({
          ...x,
          support: undefined,
          tests: x.tests.map((t) => t && [t.n, t.ic, t.diff, t.positive]),
        }))
      : [],
  tags,
  audit: audit.map(({ name, code, pb, roe, implied, histPremium, pb10, v2 }) => ({
    name,
    code,
    pb,
    roe,
    implied,
    histPremium,
    pb10,
    score: v2.score,
    tag: v2.tag,
  })),
}))
const dest = fileURLToPath(new URL('../../apps/web/public/valuation-lab/', import.meta.url))
mkdirSync(dest, { recursive: true })
const html = readFileSync(new URL('lab.template.html', import.meta.url), 'utf8')
writeFileSync(
  join(dest, 'index.html'),
  html.replace('/*EMBED*/', () => JSON.stringify(data).replaceAll('<', '\\u003c')),
)
console.log('Created ' + dest + 'index.html')
