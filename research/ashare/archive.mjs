import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
const base = process.argv[2] || 'work'
const file = (name) => new URL(name, import.meta.url)
const sha = (b) => createHash('sha256').update(b).digest('hex')
const all = new Set(),
  summary = {},
  rawHashes = {}
const n = (x, d = 2) => (x == null ? '—' : x.toFixed(d))
const setNames = ['主样本', '复核股票', '新增银行']
let s =
  '# 回测核对表\n\n截至 2026-12-18。分组按当月有效股票从低到高排序，每档约 20%。数字为扣除假设费用后的平均持有期收益或差值。重复持有期有重叠。方法与限制见 [方法说明](METHOD.md)。\n'
for (const [i, d] of ['data', 'holdout', 'newbanks'].entries()) {
  const raw = join(base, d)
  const read = (f) => JSON.parse(readFileSync(join(raw, f + '.json'), 'utf8'))
  const a = read('summary'),
    sample = read('sample'),
    hash = createHash('sha256')
  for (const item of sample) {
    if (all.has(item.code)) throw Error('overlap ' + item.code)
    all.add(item.code)
    for (const t of ['d', 'b', 'f']) {
      const p = join(raw, t + item.code + '.json')
      if (existsSync(p)) hash.update(readFileSync(p))
    }
  }
  rawHashes[d] = hash.digest('hex')
  summary[d] = {
    codes: sample.map((r) => r.code),
    ...a,
    industry: a.industry.map((x) => ({
      name: x.name,
      count: x.count,
      tests: x.tests.map((t) => t && [t.n, t.ic, t.diff, t.positive]),
    })),
  }
  s +=
    '\n## ' +
    setNames[i] +
    ' · ' +
    sample.length +
    ' 只\n\n| 交易日 | 月数 | 股票月 | 最低组 % | 第二组 % | 中间组 % | 第四组 % | 最高组 % | 高减低 pp | 胜出月份 % | 秩相关 | 高组正收益 % |\n|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n'
  for (const h of a.info.periods) {
    const t = a.metrics[h].all
    s +=
      '| ' +
      [
        h,
        t.months,
        t.n,
        ...t.q.map((v) => n(v)),
        n(t.diff),
        n(t.positive, 1),
        n(t.ic, 3),
        n(t.topWin, 1),
      ].join(' | ') +
      ' |\n'
  }
  s +=
    '\n### 252 日标签表现\n\n| 标签 | 股票月 | 平均收益 % | 中位收益 % | 正收益 % | 跑赢同月均值 % |\n|---|---:|---:|---:|---:|---:|\n'
  for (const x of a.tags[252])
    s += '| ' + [x.tag, x.n, n(x.mean), n(x.median), n(x.positive), n(x.beat)].join(' | ') + ' |\n'
}
const main = summary.data
s +=
  '\n## 银行分歧与敏感性\n\n历史 PE 溢价按旧模型基准价计，PB 情景沿用两年平均 ROE 与 2.5% 长期增速。反推 r 只解释旧公式。\n\n| 银行 | 历史 PE 溢价 % | 实际 PB | r=10% | r=12% | r=14% | 反推 r % | 旧标签 | 新相对分 | 新标签 |\n|---|---:|---:|---:|---:|---:|---:|---|---:|---|\n'
for (const x of main.audit)
  s +=
    '| ' +
    [
      x.name,
      n(x.histPremium),
      n(x.pb, 3),
      n(x.pb10, 3),
      n(x.pb12, 3),
      n(x.pb14, 3),
      n(x.implied),
      x.v1tag,
      n(x.v2.score),
      x.v2.tag,
    ].join(' | ') +
    ' |\n'
s +=
  '\n## 行业权重与主样本验证\n\n权重单位为百分比，差值单位为百分点。只比较该行业内部最高组和最低组。当月少于 5 只不分组。表内来自原始主样本的行业信息与分析结果。小行业的极端值不适合排名。\n\n| 行业 | 股票数 | PE | PB | PS | PCF | 63 日差值 | 252 日差值 | 252 日秩相关 | 设计依据 |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---|\n'
for (const x of JSON.parse(readFileSync(join(base, 'data', 'summary.json'), 'utf8')).industry)
  s +=
    '| ' +
    [
      x.name,
      x.count,
      ...x.weights,
      n(x.tests[1]?.diff),
      n(x.tests[3]?.diff),
      n(x.tests[3]?.ic, 3),
      x.why,
    ].join(' | ') +
    ' |\n'
writeFileSync(file('RESULTS.md'), s)
const versions = Object.fromEntries(
  [
    '../../packages/core/industry-value.ts',
    '../../packages/core/valuation.ts',
    'panel.mjs',
    'evaluate.mjs',
  ].map((p) => [p, sha(readFileSync(file(p)))]),
)
writeFileSync(
  file('evidence.json'),
  JSON.stringify(
    { versions, rawHashes, industryFields: ['n', 'ic', 'diff', 'positive'], summary },
    null,
    1,
  ) + '\n',
)
console.log('Checked ' + all.size + ' distinct tickers across three panels.')
