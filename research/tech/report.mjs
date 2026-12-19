import { readFileSync, writeFileSync } from 'node:fs'
const file = (name) => new URL(name, import.meta.url)
const {
  counts: c,
  metrics: m,
  horizons,
  sectors,
  examples,
  codes,
} = JSON.parse(readFileSync(file('evidence.json'), 'utf8'))
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—')
const pct = (x) => (Number.isFinite(x) ? f(x) + '%' : '—')
const spread = (a) => f(a?.diff)
const ic = (a) => f(a?.ic, 3)
const out = []
const p = (s) => out.push(s, '')
function table(cols, rows) {
  const head = cols.split('|')
  const row = (a) => '| ' + a.join(' | ') + ' |'
  out.push(row(head), row(head.map((_, i) => (i === 0 ? '---' : '---:'))), ...rows.map(row), '')
}
const y = m.all[252]
const buy = (a, k = 'actions') => a[k].find((z) => z.tag === '可考虑买入')
const b = buy(m.all[21])
const interval = (a) => a.spreadCI.map((x) => f(x)).join(' 至 ')
const states = {
  above: '超过上界',
  below: '低于下界',
  invalid: '假设无效',
  ambiguous: '未通过单调性检查',
  solved: '求得增长率',
}
p('# 科技股回测与反向 DCF 验证')
p(
  '由 [report.mjs](report.mjs) 从 [evidence.json](evidence.json) 生成。策略和样本选择见 [METHOD.md](METHOD.md)，统一标签与接入见 [README.md](README.md)。',
)
p(
  '**保留原行业分。** 以 252 个交易日为例，所有配对记录中，原行业分的高低组收益差为 ' +
    spread(y.base) +
    ' 个百分点，增长压力分为 ' +
    spread(y.reverse) +
    '，融合分为 ' +
    spread(y.fusion) +
    '。融合分在复核组也落后。反向 DCF 适合解释价格要求，暂不增加公共分的权重。',
)
p(
  '**不开放自动买点。** 严格时点模拟有 ' +
    (b?.n ?? 0) +
    ' 条可观察 21 日的候选，收益为正的比例为 ' +
    pct(b?.positive) +
    '，平均收益 ' +
    pct(b?.mean) +
    '。可观察 252 日的候选为 ' +
    (buy(y)?.n ?? 0) +
    ' 条。历史样本不足以验证买入条件。',
)
p('## 覆盖与失效')
p(
  '固定 2020 年末沪深样本，覆盖 ' +
    sectors.length +
    ' 个细行业、' +
    c.stocks +
    ' 只股票。日线 ' +
    c.daily +
    ' 条，截止日 2026-12-18。2021 年 1 月至 2026 年 11 月的 ' +
    c.months +
    ' 个月末共 ' +
    c.total +
    ' 条有报价的股票月记录，另缺 ' +
    c.missing +
    ' 条。行业分有效 ' +
    c.old +
    ' 条，基准反向 DCF 求解成功 ' +
    c.dcf +
    ' 条（' +
    pct((100 * c.dcf) / c.total) +
    '），可配对 ' +
    c.paired +
    ' 条。次日无报价或触发涨跌幅过滤共 ' +
    c.blocked +
    ' 条，回测还须有完整持有窗口。',
)
table(
  '基准反向 DCF 状态|股票月数',
  Object.entries(c.states).map(([k, v]) => [states[k] ?? k, v]),
)
p('## 评分排序')
p(
  '同一批可评分股票，每月分别按三种得分从低到高分五组。高减低为最高组减最低组的持有期收益差，单位为百分点。每月等权，再对月份等权。IC 为月内得分与未来收益的秩相关系数均值。正数代表高分股票倾向于表现更好。下表不表示年化收益、策略净值或交易胜率。',
)
for (const [k, label] of [
  ['all', '全部'],
  ['primary', '主样本'],
  ['check', '复核样本'],
]) {
  p('### ' + label + ' · ' + codes.filter((a) => k === 'all' || a[2] === k).length + ' 只')
  table(
    '交易日|月份|股票月|行业高减低|压力高减低|融合高减低|行业 IC|压力 IC|融合 IC',
    horizons.map((h) => {
      const { base: a, reverse: r, fusion: t } = m[k][h]
      return [h, a.months, a.n, spread(a), spread(r), spread(t), ic(a), ic(r), ic(t)]
    }),
  )
}
p('## 252 日结果拆解')
p(
  '信号日期覆盖 ' +
    y.base.from +
    ' 至 ' +
    y.base.to +
    '。前五组为平均收益。末列是月度高减低的近似 95% 区间，单位为百分点，已对重叠持有期做近似修正。以下区间对应每个分数各自的收益差，无法直接说明两种模型之间的差异具有统计显著性。',
)
table(
  '指标|最低|次低|中间|次高|最高|高减低|区间',
  [
    ['原行业分', y.base],
    ['增长压力分', y.reverse],
    ['经营质量分', y.quality],
    ['低隐含增速优先', y.growth],
    ['融合试验分', y.fusion],
  ].map(([name, a]) => [name, ...a.q.map(pct), spread(a), interval(a)]),
)
table(
  '信号年份|月份|行业高减低|压力高减低|融合高减低',
  y.base.yearly.map(([yr, n, d]) => [
    yr,
    n,
    f(d),
    ...[y.reverse, y.fusion].map((a) => f(a.yearly.find((z) => z[0] === yr)?.[2])),
  ]),
)
p(
  '不同年份结果波动较大。相同股票在多个月重复出现，2025 年信号对总体结果影响较大。复核组与主样本共享市场环境，仍需积累新的时期做验证。',
)
table(
  '口径|股票月|高减低|IC',
  [
    ['无需 DCF 的行业分', y.baseFull],
    ['2024 年起行业分', y.lateBase],
    ['2024 年起融合分', y.late],
    ['退市按末价的融合分', y.alt],
    ['两套日期交集 · 严格融合分', y.strictIntersection],
    ['两套日期交集 · 仅公告日融合分', y.noticeIntersection],
  ].map(([label, a]) => [label, a?.n ?? 0, spread(a), ic(a)]),
)
p('## 统一价格标签 · 252 日')
p(
  '包含有行业分但没有反向解的记录。每条股票月等权，相对收益为同期同一研究样本均值之差。盈利比例只回答该标签出现后收益为正的频率。',
)
table(
  '价格|股票月|股票数|均值|中位数|相对收益（百分点）|盈利比例',
  ['估值过低', '估值偏低', '估值合理', '估值偏高', '估值过高'].map((tag) => {
    const a = y.tags.find((z) => z.tag === tag)
    return [tag, a?.n ?? 0, a?.stocks ?? 0, pct(a?.mean), pct(a?.median), f(a?.edge), pct(a?.positive)]
  }),
)
p(
  '“估值过低”没有稳定优于“估值偏低”。标签表示相对自身估值基准的偏离程度，不能直接映射为投资回报或交易指令。',
)
p('## 个人动作 · 可考虑买入')
table(
  '交易日|股票月|股票数|月份|均值|中位数|盈利比例|仅公告日记录数',
  horizons.map((h) => {
    const a = buy(m.all[h])
    return [
      h,
      a?.n ?? 0,
      a?.stocks ?? 0,
      a?.months ?? 0,
      pct(a?.mean),
      pct(a?.median),
      pct(a?.positive),
      buy(m.all[h], 'noticeActions')?.n ?? 0,
    ]
  }),
)
p(
  '模拟假设未持仓、交易和基本面外部审查通过。实际接入时未知项必须暂停判断。历史上有 ' +
    c.oldReports +
    ' 条记录的可用报表超过 250 天，触发时效限制。末列仅做诊断，忽略修订时间可能提前使用了当时未知的数据。无数据以横线显示。',
)
p('## 亏损或盈亏平衡的科技股')
p(
  '仅统计能取得建模基础数据、当时可见滚动归母利润不大于零的记录。' +
    c.loss +
    ' 条中有 ' +
    c.lossSolved +
    ' 条能反推出增长率（' +
    pct((100 * c.lossSolved) / c.loss) +
    '），其中 ' +
    c.lossWithoutRatingSolved +
    ' 条没有公共行业分，仍可解释市场要求。其余记录保留原因，不强行给出增速。',
)
table(
  '交易日|压力分股票月|压力高减低|压力差值区间|压力 IC|低隐含增速优先股票月|低隐含增速优先高减低|低隐含增速优先 IC',
  horizons.map((h) => {
    const { lossPressure: a, lossGrowth: g } = m.all[h]
    return [h, a?.n ?? 0, spread(a), a ? interval(a) : '—', ic(a), g?.n ?? 0, spread(g), ic(g)]
  }),
)
p(
  '两种排序各自在可求解的非盈利股票中分组，不要求有公共行业分。压力分封顶或触底可能使整月同分，此时跳过该月。252 日压力分的高低组均值差区间跨零，平均秩相关为负，未显示稳定的排序能力。亏损股仅提供情景分析。',
)
p('## 细行业 · 252 日')
table(
  '细行业|股票月|行业高减低|融合高减低|行业 IC|融合 IC',
  sectors.map(({ name, stats }) => {
    const a = stats.find((z) => z.h === 252)
    return [name, a?.n ?? 0, f(a?.base), f(a?.fusion), f(a?.baseIC, 3), f(a?.fusionIC, 3)]
  }),
)
p(
  '每个细行业仅抽取 20 只股票，分组在行业内重新计算。半导体、元件等存在高分组落后现象，不能用全样本均值替代单个行业的表现。',
)
p('## 反向 DCF 样例')
p(
  '以 2026-12-18 为估值日，三列折现率对应未来五年所需的营收年复合增速。历史基准已限幅，末年利润率为假设的税后经营利润率。这些结果用于检查假设的敏感性，不能视为公司业绩预测。',
)
table(
  '股票|价格标签|历史基准|末年利润率|8.5%|10%|11.5%|提示',
  examples
    .filter((a) => a.tech)
    .map(({ name, code, tag, tech: t }) => [
      code + ' ' + name,
      tag ?? '无评级',
      pct(t.anchor),
      pct(t.margin * 100),
      ...t.scenarios.map((s) => (s.state === 'solved' ? pct(s.growthPct) : states[s.state])),
      t.warnings.join('、') || '—',
    ]),
)
p(
  '数据来自 [东方财富估值分析](https://data.eastmoney.com/gzfx/) 和 [财报中心](https://data.eastmoney.com/bbsj/)。历史分类、估值倍数以及财务数据可能回填。涨跌幅近似复权、进入过滤、报表滞后、退市处理和重叠持有期都会影响结论。研究结果仅覆盖所列样本和时点。',
)
writeFileSync(file('RESULTS.md'), out.join('\n'))
