import { test } from './stats.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const { out, horizons } = JSON.parse(readFileSync(join(process.argv[2], 'panel.json'), 'utf8'))
const rows = out.filter((x) => Number.isFinite(x.candidate))
if (!rows.length) throw Error('Run panel.mjs first')
const paired = rows.filter((x) => x.fusion != null)
const f = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—')
const lines = [
  '# 青衡 0.4 同样本检验',
  '',
  '单位为百分点。各月按得分分五组，比较最高组与最低组的平均持有期收益差，再对月份等权。IC 是分数与未来收益的月均秩相关。区间为新版收益差的近似 95% 区间。',
  '',
  '次日过滤后共 ' +
    out.length +
    ' 条股票月，利润率情景可算 ' +
    out.filter((x) => x.stress).length +
    ' 条，原增长率可解 ' +
    out.filter((x) => x.reverse != null).length +
    ' 条，两项都能算 ' +
    out.filter((x) => x.reverse != null && x.stress).length +
    ' 条。新评分可配对 ' +
    rows.length +
    ' 条。',
  '',
  '|样本|交易日|记录|公共分|只加质量|只扣风险|只加反向DCF|新版试验|旧 IC|新 IC|新版区间|',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
]
const summary = {}
function table(a, name, hs) {
  for (const h of hs) {
    const models = ['relative', 'qualityOnly', 'riskOnly', 'dcfOnly', 'candidate']
    if (name === '原配对') models.push('fusion')
    const res = Object.fromEntries(models.map((k) => [k, test(a, h, k)]))
    const b = res.relative,
      v = res.candidate
    if (!v || !b) continue
    if (Object.values(res).some((x) => x.n !== b.n)) throw Error('unpaired ' + name)
    summary[name + h] = res
    lines.push(
      '|' +
        [
          name,
          h,
          b.n,
          ...models.slice(0, 5).map((k) => f(res[k].diff)),
          b.ic.toFixed(3),
          v.ic.toFixed(3),
          v.spreadCI.map(f).join(' 至 '),
        ].join('|') +
        '|',
    )
  }
}
table(rows, '全部', horizons)
table(paired, '原配对', [252])
table(
  rows.filter((x) => x.bucket === 'check'),
  '60只复核',
  [63, 252],
)
table(
  rows.filter((x) => x.date < '2024'),
  '2021–23',
  [252],
)
table(
  rows.filter((x) => x.date >= '2024'),
  '2024起',
  [252],
)
table(
  rows.filter((x) => x.timing <= 250),
  '财报≤250天',
  [63, 252],
)
table(
  rows.filter((x) => x.sector === '半导体'),
  '半导体',
  [252],
)
const prior = summary['原配对252']
lines.push(
  '',
  '原配对沿用 0.3 可计算融合分的交集。原融合分 252 日高低差为 ' +
    f(prior.fusion.diff) +
    '。其余行以有新版试验分和原公共分的记录比较。',
  '',
  '## 低估股票的风险检验',
  '',
  '限定当前估值偏低、过低。每条股票月等权，统计到期亏损至少 20% 的比例，非期间最大回撤。',
  '',
  '|交易日|组别|记录|股票数|跌至少20%|平均收益|',
  '|---|---|---:|---:|---:|---:|',
)
for (const h of [63, 252]) {
  const low = rows.filter((x) => ['估值偏低', '估值过低'].includes(x.tag) && Number.isFinite(x.ret[h]))
  for (const [label, a] of [
    ['全部', low],
    ['风险提示', low.filter((x) => x.flagged)],
    ['未提示', low.filter((x) => !x.flagged)],
  ]) {
    lines.push(
      '|' +
        [
          h,
          label,
          a.length,
          new Set(a.map((x) => x.code)).size,
          f((100 * a.filter((x) => x.ret[h] <= -20).length) / a.length) + '%',
          f(a.reduce((s, x) => s + x.ret[h], 0) / a.length) + '%',
        ].join('|') +
        '|',
    )
  }
}
lines.push(
  '',
  '2020 年末选股，2021 年 1 月至 2026 年 11 月发出信号，数据截至 2026-12-18。股票重复、持有期重叠，复核股在此前研究已观察，不能算新的盲测。详见 [方法](QUALITY.md)。',
)
writeFileSync(new URL('comparison.md', import.meta.url), lines.join('\n') + '\n')
writeFileSync(new URL('comparison.json', import.meta.url), JSON.stringify(summary, null, 1) + '\n')
