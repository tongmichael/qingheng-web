/** 青衡 A 股行业相对估值。只读收盘快照。所有倍数先和本股历史比，再按行业权重汇总。 */
export const industryVersion = 'qh-industry/0.2.0'
type Spec = [string, number[], string, string]
// 顺序为 PE、PB、PS、经营现金流市现率。行业名为研究归类，不表示官方指数成分。
export const sectors: Spec[] = [
  ['银行', [30, 70, 0, 0], '银行 银行Ⅱ', '以净资产为主，盈利能力校验，单独检查资产质量与息差'],
  [
    '非银金融',
    [35, 65, 0, 0],
    '证券Ⅱ 证券 证券公司 券商 多元金融',
    '以资本为基础，减少交易周期对利润的影响',
  ],
  ['房地产', [0, 75, 25, 0], '房地产开发 房地产服务', '净资产配合销售规模，需另查减值和债务'],
  [
    '农林牧渔',
    [0, 60, 40, 0],
    '种植业 养殖业 饲料 农产品加工 农业综合Ⅱ 动物保健Ⅱ 林业Ⅱ 渔业',
    '盈利随养殖、农产品周期波动，使用资产和收入',
  ],
  ['煤炭', [0, 65, 20, 15], '煤炭开采 焦炭Ⅱ', '淡化煤价高点低PE，校验现金回收'],
  ['石油石化', [0, 60, 25, 15], '油气开采Ⅱ 炼化及贸易 油服工程', '油价周期下比较净资产、收入和现金流'],
  ['钢铁', [0, 75, 25, 0], '冶钢原料 普钢 特钢Ⅱ', '钢价及价差波动，主要比较净资产'],
  [
    '有色金属',
    [0, 70, 30, 0],
    '工业金属 贵金属 小金属 金属新材料 能源金属',
    '盈利随金属价格波动，使用净资产和收入',
  ],
  [
    '基础化工',
    [15, 50, 35, 0],
    '化学原料 化学制品 农化制品 化学纤维 塑料 橡胶 非金属材料Ⅱ',
    '资产和销售规模为主，降低价差周期影响',
  ],
  ['建筑材料', [15, 50, 35, 0], '水泥 玻璃玻纤 装修建材', '产能与地产周期敏感，降低当期利润权重'],
  [
    '建筑装饰',
    [20, 45, 25, 10],
    '房屋建设Ⅱ 基础建设 专业工程 装修装饰Ⅱ 工程咨询服务Ⅱ',
    '比较资本和订单兑现，需另查应收款',
  ],
  [
    '电子',
    [30, 30, 40, 0],
    '半导体 光学光电子 元件 消费电子 电子化学品Ⅱ 其他电子Ⅱ',
    '产品周期明显，以收入结合利润与净资产',
  ],
  ['计算机', [25, 15, 60, 0], '计算机设备 软件开发 IT服务Ⅱ', '软件研发费用前置，以收入作主要参照'],
  ['通信', [30, 20, 30, 20], '通信设备 通信服务', '比较收入、盈利与运营现金流'],
  [
    '传媒',
    [35, 15, 50, 0],
    '广告营销 数字媒体 游戏Ⅱ 影视院线 电视广播Ⅱ 出版',
    '内容兑现不均，收入与盈利并看',
  ],
  [
    '电力设备',
    [20, 40, 40, 0],
    '电池 光伏设备 电网设备 其他电源设备Ⅱ 风电设备 电机Ⅱ',
    '关注扩产周期，降低短期利润权重',
  ],
  [
    '机械设备',
    [40, 35, 25, 0],
    '工程机械 自动化设备 轨交设备Ⅱ 通用设备 专用设备',
    '产能与盈利并看，收入辅助',
  ],
  [
    '国防军工',
    [25, 35, 40, 0],
    '航空装备Ⅱ 军工电子Ⅱ 航海装备Ⅱ 航天装备Ⅱ 地面兵装Ⅱ',
    '交付节奏不均，重视收入及资产',
  ],
  [
    '汽车',
    [30, 35, 35, 0],
    '乘用车 汽车零部件 摩托车及其他 商用车 汽车服务',
    '销量、利润和资本占用共同评估',
  ],
  [
    '家用电器',
    [50, 15, 15, 20],
    '白色家电 家电零部件Ⅱ 小家电 厨卫电器 黑色家电 照明设备Ⅱ 其他家电Ⅱ',
    '重视盈利和现金回收',
  ],
  [
    '食品饮料',
    [55, 0, 25, 20],
    '白酒Ⅱ 非白酒 调味发酵品Ⅱ 饮料乳品 食品加工 休闲食品',
    '以持续盈利为主，收入、现金流校验',
  ],
  ['美容护理', [40, 0, 40, 20], '医疗美容 个护用品 化妆品', '品牌与渠道价值较难反映在净资产中'],
  ['纺织服饰', [35, 35, 30, 0], '服装家纺 饰品 纺织制造', '存货和品牌并重，收入辅助校验'],
  ['轻工制造', [35, 35, 30, 0], '家居用品 文娱用品 造纸 包装印刷', '产品周期与资本效率并看'],
  [
    '医药生物',
    [40, 15, 45, 0],
    '化学制药 医疗器械 医疗服务 生物制品 中药Ⅱ 医药商业',
    '利润和收入并重，不给未商业化管线定价',
  ],
  [
    '商贸零售',
    [35, 25, 20, 20],
    '互联网电商 一般零售 贸易Ⅱ 专业连锁Ⅱ 旅游零售Ⅱ',
    '薄利高周转，交叉检查利润与现金流',
  ],
  ['社会服务', [25, 25, 50, 0], '教育 旅游及景区 酒店餐饮 专业服务 体育Ⅱ', '客流波动，收入为主'],
  [
    '交通运输',
    [20, 45, 15, 20],
    '物流 铁路公路 航运港口 航空机场',
    '重资产和运价周期，重视资产及现金流',
  ],
  ['公用事业', [30, 35, 0, 35], '电力 燃气Ⅱ', '比较受监管资产、盈利和经营现金流'],
  ['环保', [25, 40, 15, 20], '环保设备Ⅱ 环境治理', '比较项目资产和经营回款'],
  ['综合', [30, 50, 20, 0], '综合Ⅱ', '多元经营以净资产为主，需另做分部估值'],
  ['保险', [15, 85, 0, 0], '保险Ⅱ', '保险以净资产为代理，缺内含价值和偿付能力，单列观察'],
]
const mapping = new Map<string, Spec>()
for (const s of sectors) for (const k of [s[0], ...s[2].split(' ')]) mapping.set(k, s)
export const industryOf = (sector: string) => mapping.get(sector?.trim())?.[0] ?? null
export type Multiple = [
  date: string,
  pe: number | null,
  pb: number | null,
  pcf: number | null,
  ps: number | null,
]
export type BankReport = [
  date: string,
  notice: string,
  updated: string,
  npl: number | null,
  coverage: number | null,
  cet1: number | null,
  nim: number | null,
]
export type IndustrySnapshot = {
  code: string
  sector: string
  date: string
  close: number
  current: Multiple
  history: readonly Multiple[]
  bank?: readonly BankReport[]
  fallback?: boolean
  quoteOnly?: boolean
  riskWarning?: boolean
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const pos = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0
const round = (x: number) => Math.round(x * 100) / 100
const valid = (d: string) =>
  typeof d === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d
const month = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7))
const median = (v: number[]) => {
  const a = v.slice().sort((x, y) => x - y)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
const names = ['PE', 'PB', 'PS', 'PCF']
const inputs = (r: Multiple) => [r[1], r[2], r[4], r[3]]
type Part = {
  metric: string
  weight: number
  count: number
  current: number
  median: number
  ratio: number
}
type BankCheck = {
  period: string
  prior: string
  asKnown: string
  changes: (number | null)[]
  adjustmentPct: number
  levels: (number | null)[]
}
export type IndustryValue = {
  version: string
  asOf: string
  code: string
  industry: string | null
  score: number | null
  tag: string
  reference: number | null
  premiumPct: number | null
  parts: Part[]
  bank: BankCheck | null
  notes: string[]
  status: 'ok' | 'limited' | 'unavailable'
}
// 同期比，按公告与本份数据修订日两者中较晚者控制可见性。
function credit(rows: readonly BankReport[], asOf: string): BankCheck | null {
  const fs = rows
    .filter(
      (r) =>
        r &&
        valid(r[0]) &&
        valid(r[1]) &&
        valid(r[2]) &&
        r[0] <= r[1] &&
        r[1] < asOf &&
        r[2] < asOf &&
        r[2] >= r[0],
    )
    .sort((a, b) => b[0].localeCompare(a[0]) || b[2].localeCompare(a[2]))
  const x = fs[0]
  if (!x || Date.parse(asOf) - Date.parse(x[0]) > 600 * 86400000) return null
  const y = fs.find((r) => r[0] === String(+x[0].slice(0, 4) - 1) + x[0].slice(4))
  if (!y) return null
  const changes = [3, 4, 5, 6].map((i) => {
    const u = x[i],
      v = y[i]
    return pos(u) && pos(v) ? round(u - v) : null
  })
  if (changes.filter((z) => z !== null).length < 2) return null
  const adjustmentPct = changes.reduce<number>(
    (s, z, i) => s + (z === null ? 0 : clamp(z * [-12, 0.04, 1.5, 8][i], -3, 3)),
    0,
  )
  return {
    period: x[0],
    prior: y[0],
    asKnown: [x[1], x[2], y[1], y[2]].sort().at(-1)!,
    changes,
    adjustmentPct: round(adjustmentPct),
    levels: [x[3], x[4], x[5], x[6]],
  }
}
export function industryValue(s: IndustrySnapshot, asOf: string): IndustryValue {
  const spec = mapping.get(s.sector?.trim())
  const out: IndustryValue = {
    version: industryVersion,
    code: s.code,
    asOf,
    industry: spec?.[0] ?? null,
    score: null,
    tag: '无法评估',
    reference: null,
    premiumPct: null,
    parts: [],
    bank: null,
    notes: [],
    status: 'unavailable',
  }
  function stop(msg: string) {
    out.notes.push(msg)
    return out
  }
  if (!spec) return stop('缺少受支持的行业')
  if (
    !valid(asOf) ||
    s.date !== asOf ||
    !s.current ||
    s.current[0] !== asOf ||
    !pos(s.close) ||
    s.fallback ||
    s.quoteOnly ||
    s.riskWarning ||
    !/^(?:60[0135]|68[89]|00[0123]|30[01]|920)\d{3}$/.test(s.code)
  )
    return stop('证券、风险状态或收盘时点无效')
  if (!Array.isArray(s.history)) return stop('缺少历史倍数')
  const byMonth = new Map<number, Multiple>()
  const seen = new Set<string>()
  for (const r of s.history) {
    if (!r || !valid(r[0])) return stop('历史日期有误')
    const k = month(asOf) - month(r[0])
    if (k < 1 || k > 36) continue
    if (seen.has(r[0])) return stop('历史日期重复')
    seen.add(r[0])
    if (!byMonth.has(k) || byMonth.get(k)![0] < r[0]) byMonth.set(k, r)
  }
  if (byMonth.size < 24 || !byMonth.has(1)) return stop('缺少上月或不足24个月')
  const current = inputs(s.current)
  if (!pos(current[1])) return stop('无有效市净率或净资产为负')
  if (spec[0] === '银行' && !pos(current[0])) return stop('银行缺少有效盈利')
  const weights = spec[1]
  const hist = [...byMonth.values()].map(inputs)
  for (let i = 0; i < 4; i++) {
    if (!weights[i]) continue
    const v = current[i],
      xs = hist.map((r) => r[i]).filter(pos)
    if (!pos(v) || xs.length < 18) {
      out.notes.push(names[i] + '不可比')
      continue
    }
    const m = median(xs),
      ratio = v / m
    if (!pos(ratio)) continue
    out.parts.push({
      metric: names[i],
      weight: weights[i],
      count: xs.length,
      current: v,
      median: m,
      ratio,
    })
  }
  const total = out.parts.reduce((a, p) => a + p.weight, 0)
  if (total < 65 || !out.parts.some((p) => p.weight === Math.max(...weights)))
    return stop('可用权重不足65%或缺核心指标')
  let log = 0
  for (const part of out.parts) {
    log += (part.weight / total) * Math.log(clamp(part.ratio, 0.25, 4))
    part.weight = round((part.weight * 100) / total)
  }
  if (spec[0] === '银行') {
    out.bank = credit(s.bank ?? [], asOf)
    if (!out.bank) out.notes.push('缺少可验证的银行同期风险数据，仅用历史倍数')
    else if (out.bank.changes.includes(null)) out.notes.push('银行风险指标部分缺失，缺项不加减分')
  }
  const ratio = Math.exp(log) / (1 + (out.bank?.adjustmentPct ?? 0) / 100)
  const vals = out.parts.map((p) => p.ratio)
  const conflict = Math.min(...vals) <= 0.9 && Math.max(...vals) >= 1.1
  if (conflict) out.notes.push('倍数方向分歧，保留相对分，取消极端标签')
  if (!pos(current[0])) out.notes.push('亏损或PE缺失，仅供历史比较')
  if (spec[0] === '保险') out.notes.push('缺内含价值和偿付能力指标')
  if (spec[0] === '房地产') out.notes.push('未按资产净值核减存货、债务风险')
  out.status = out.notes.length ? 'limited' : 'ok'
  out.score = round(100 / (1 + ratio ** 4))
  out.reference = round(s.close / ratio)
  out.premiumPct = round(100 * (ratio - 1))
  const high = out.status === 'ok' && vals.length >= 2 && Math.min(...vals) >= 1.1
  const low = out.status === 'ok' && vals.length >= 2 && Math.max(...vals) <= 0.9
  out.tag = conflict
    ? '倍数分歧'
    : !pos(current[0])
      ? '盈利待核'
      : out.premiumPct >= 40 && high
        ? '严重偏高'
        : out.premiumPct >= 10
          ? '相对偏高'
          : out.premiumPct <= -30 && low
            ? '显著偏低'
            : out.premiumPct <= -10
              ? '相对偏低'
              : '接近历史中枢'
  return out
}

/** 探索性比较分。与相对估值分分列，不决定价格标签或下单。 */
export function earningsSupport(s: IndustrySnapshot, asOf: string) {
  const rating = industryValue(s, asOf)
  if (rating.score == null) return null
  const [, pe, pb, pcf] = s.current
  if (!pos(pb)) return null
  const dates = new Map<number, Multiple>()
  for (const r of s.history) {
    const k = month(asOf) - month(r[0])
    if (k >= 1 && k <= 36 && (!dates.has(k) || dates.get(k)![0] < r[0])) dates.set(k, r)
  }
  const returns = [...dates.values()]
    .map((r) => (pos(r[2]) && r[1] !== null && Number.isFinite(r[1]) && r[1] !== 0 ? r[2] / r[1] : null))
    .filter((x): x is number => x !== null)
  if (returns.length < 18 || !pe || !Number.isFinite(pe)) return null
  const bank = rating.industry === '银行'
  // PB/PE 为当期盈利与期末净资产之比，不使用未公告的年报。
  const earningPower = (median(returns) + pb / pe) / 2
  const to100 = (v: number) => clamp(v, 0, 100)
  const yieldScore = to100((100 * earningPower) / pb / (bank ? 0.25 : 0.1))
  const quality = to100((100 * earningPower) / 0.2)
  let control = 50
  if (bank) {
    const levels = rating.bank?.levels ?? []
    const points = levels.map((x, i) =>
      pos(x) ? to100((100 * (x - [2.5, 100, 7, 1][i])) / [-2, 300, 8, 2][i]) : 50,
    )
    if (points.length) control = points.reduce((a, b) => a + b, 0) / points.length
  } else if (rating.industry !== '保险' && rating.industry !== '非银金融') {
    if (pe < 0 || (pcf !== null && pcf < 0)) control = 0
    else if (pos(pcf)) control = to100((50 * pe) / pcf)
  }
  const score = round(0.3 * rating.score + 0.4 * yieldScore + 0.2 * quality + 0.1 * control)
  return {
    score,
    relative: rating.score,
    yieldScore: round(yieldScore),
    quality: round(quality),
    control: round(control),
  }
}
