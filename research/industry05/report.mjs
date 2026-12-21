import { readFileSync, writeFileSync } from 'node:fs'
const path = (f) => new URL(f, import.meta.url)
const { results: r, sectors, traps, counts } = JSON.parse(readFileSync(path('evidence.json')))
const num = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—')
const compact = (x) => (x ? { diff: x.diff, aboveMedian: x.aboveMedian } : null)
const data = {}
for (const h of [63, 252]) {
  const a = r['全部'][h],
    b = r['后期复核'][h]
  data[h] = {
    base: compact(a.score),
    peer: compact(a.peer),
    late: compact(b.score),
    latePeer: compact(b.peer),
    sectors: sectors.map((x) => {
      const g = h === 63 ? x.short : x.all,
        t = h === 63 ? x.finShort : x.fin
      return {
        name: x.s,
        n: x.n,
        base: compact(g.score),
        peer: compact(g.peer),
        fin: compact(t.score),
        both: compact(t.both),
      }
    }),
  }
}
writeFileSync(
  path('../../apps/web/src/components/industry-result.json'),
  JSON.stringify(data, null, 1) + '\n',
)
const doc = [
  '# 全行业回测 · 0.5 研究版',
  '',
  '771 只股票，32 个行业。定价统一沿用原行业分。算法、样本和时间限制见 [README](README.md)。计算结果和逐股分组见 [evidence.json](evidence.json)。',
  '',
  '## 行业相对价格与同行市净率',
  '',
  '高低差为五分组中最高组减最低组平均持有期收益，单位百分点。命中指最高组收益超过当月样本中位数的比例。区间针对两套算法高低差的变化。',
  '',
  '|样本|天数|股票月|旧命中%|同行命中%|旧高低差|同行高低差|差异95%区间|旧IC|同行IC|',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
]
const line = (a) => doc.push('|' + a.join('|') + '|')
for (const k of ['全部', '主样本', '复核', '早期', '后期', '后期复核', '末价'])
  for (const [h, g] of Object.entries(r[k])) {
    const a = g.score,
      b = g.peer
    line([
      k,
      h,
      a.n,
      num(a.aboveMedian),
      num(b.aboveMedian),
      num(a.diff),
      num(b.diff),
      b.ci.map(num).join(' 至 '),
      a.ic.toFixed(3),
      b.ic.toFixed(3),
    ])
  }
doc.push(
  '',
  '全期同行试验在 ' +
    sectors.filter((s) => s.all.peer.diff > s.all.score.diff).length +
    ' 个行业的一年高低差超过原分。后期复核不稳定，不替换公共分。',
  '',
  '## 财报效果拆解',
  '',
  '各列为同一批可核财报记录上的高低差。旧分与新分只作研究比较。',
  '',
  '|样本|交易日|股票月|原分|质量|风险|两者合并|去重|限新鲜|盈利收益率|趋势|同行|',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
)
for (const k of ['可核财报', '财报复核', '科技', '新鲜', '滞后'])
  for (const [h, g] of Object.entries(r[k]))
    if (g.score)
      line([
        k,
        h,
        g.score.n,
        ...['score', 'blend', 'penalty', 'both', 'single', 'fresh', 'candidate', 'trend', 'peer'].map(
          (z) => num(g[z].diff),
        ),
      ])
doc.push(
  '',
  '一年期财报交集中，原分高低组收益分别为 10.27% 和 1.67%，合并后为 9.48% 和 4.03%。低分组回报上升是组间差距缩小的主要算术来源。合并前后高组跑赢当月中位数的比例为 50.85% 和 51.10%。',
  '',
  '## 估值偏低及过低股票的风险',
  '',
  '|交易日|风险提示|记录|平均质量分|到期跌至少20%比例|平均收益%|可匹配行业月|同行同月下跌比例|',
  '|---|---|---:|---:|---:|---:|---:|---:|',
)
for (const t of traps)
  line([
    t.h,
    t.bad ? '有' : '无',
    t.n,
    num(t.quality),
    num(t.loss) + '%',
    num(t.ret),
    t.matched,
    num(t.lossMatched) + '%',
  ])
doc.push(
  '',
  '一年期风险组平均质量分也低约 31 分，两个信号重叠。去重后只回升少量。风险组大跌率偏高但平均收益略高，说明直接惩罚分数可能错过高回报股票。63 日按行业月配对后方向改变。',
)
for (const h of [252, 63]) {
  doc.push(
    '',
    '## ' + h + ' 个交易日 · 各自行业内分组',
    '',
    '前两组和后两组分别配对。金融和地产不套普通企业质量规则。',
    '',
    '|行业|股票|股票月|原分高低差|同行高低差|原命中%|同行命中%|财报股票月|财报原分差|财报合并差|',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  )
  for (const x of sectors) {
    const a = h === 63 ? x.short : x.all,
      b = h === 63 ? x.finShort : x.fin
    line([
      x.s,
      x.n,
      a.score.n,
      num(a.score.diff),
      num(a.peer.diff),
      num(a.score.aboveMedian),
      num(a.peer.aboveMedian),
      b.score?.n ?? '—',
      num(b.score?.diff),
      num(b.both?.diff),
    ])
  }
}
writeFileSync(path('RESULTS.md'), doc.join('\n') + '\n')
