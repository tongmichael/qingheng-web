import type { IndustryValue } from './industry-value'
import type { TechResult } from './tech-dcf'
export const labelVersion = 'qh-tags/0.3.0'
export const priceTags = ['估值过低', '估值偏低', '估值合理', '估值偏高', '估值过高'] as const
export const actionTags = ['可考虑买入', '持有', '观察', '复核风险', '暂不判断'] as const
export type ActionInput = {
  code: string
  asOf: string
  holding: boolean
  // 由上游按同日交易状态、风险警示、财务状况与个人风险限额核验。未知一律暂停。
  tradeRisk: 'pass' | 'blocked' | 'unknown'
  fundamentals: 'pass' | 'blocked' | 'unknown'
  tech?: TechResult
  sector: string
}
// 高低阈值按各证券对应参考基准的溢价率计算。证据不足和分歧使用独立状态。
export function priceLabel(v: IndustryValue) {
  const p = v.premiumPct
  const valid =
    v.status !== 'unavailable' &&
    p !== null &&
    Number.isFinite(p) &&
    v.score !== null &&
    Number.isFinite(v.score) &&
    v.score >= 0 &&
    v.score <= 100
  const ratios = v.parts.map((a) => a.ratio)
  const split = ratios.some((x) => x <= 0.9) && ratios.some((x) => x >= 1.1)
  const strong = v.status === 'ok' && ratios.length >= 2 && !split
  const label = !valid
    ? null
    : p <= -30 && strong && ratios.every((x) => x <= 0.9)
      ? priceTags[0]
      : p <= -10
        ? priceTags[1]
        : p >= 40 && strong && ratios.every((x) => x >= 1.1)
          ? priceTags[4]
          : p >= 10
            ? priceTags[3]
            : priceTags[2]
  const condition = !valid
    ? '数据不足'
    : split
      ? '倍数分歧'
      : v.tag === '盈利待核'
        ? '盈利待核'
        : v.status === 'limited'
          ? '有限参考'
          : '完整'
  return { version: labelVersion, price: label, condition, notes: [...v.notes] }
}
export const candidateScore = 65
function meetsPriceTest(score: number, price: ReturnType<typeof priceLabel>['price']) {
  return score >= candidateScore && (price === '估值偏低' || price === '估值过低')
}

// 公共列表只做估值初筛。个人模拟另行核验交易风险、基本面及科技股现金流。
export function buyAdvice(
  labels: ReturnType<typeof priceLabel>,
  score: number | null,
  index: boolean,
  stale: boolean,
) {
  if (index) return { label: '不适用', tone: 'neutral', reason: '指数不参与个股买入筛选。' }
  if (stale) return { label: '暂不判断', tone: 'neutral', reason: '收盘估值已过期，请更新行情后再看。' }
  if (labels.price === null || score === null || !Number.isFinite(score))
    return { label: '暂不判断', tone: 'neutral', reason: labels.notes.at(-1) ?? '没有足够的估值数据。' }
  if (labels.condition !== '完整')
    return { label: '先核实', tone: 'check', reason: labels.condition + '，先核对估值依据和最新财报。' }
  if (labels.price === '估值过高')
    return { label: '暂不买入', tone: 'avoid', reason: '价格明显高于参考价，多个指标都偏高。' }
  if (labels.price === '估值偏高')
    return {
      label: '等待回落',
      tone: 'wait',
      reason: '收盘价高于参考价至少 10%，等价格回落后重新评估。',
    }
  if (meetsPriceTest(score, labels.price))
    return {
      label: '买入候选',
      tone: 'candidate',
      reason:
        '估值偏低或过低且综合分达到 ' +
        candidateScore +
        ' 分。仅通过价格初筛，还需核对财报、交易风险和资金安排。',
    }
  return {
    label: '继续观察',
    tone: 'watch',
    reason:
      labels.price === '估值合理'
        ? '收盘价与参考价相差不到 10%，尚未达到低估条件。'
        : '估值较低，但综合分还未达到 ' + candidateScore + ' 分。',
  }
}

export function ratingTags(v: IndustryValue, x: ActionInput) {
  const pub = priceLabel(v)
  const result = (action: (typeof actionTags)[number], reason: string) => ({ ...pub, action, reason })
  if (x.code !== v.code || x.asOf !== v.asOf || typeof x.holding !== 'boolean' || !x.sector?.trim())
    return result('暂不判断', '证券、行业、持仓状态或交易日不符')
  if (x.tradeRisk === 'blocked' || x.fundamentals === 'blocked')
    return result('复核风险', '风险或基本面检查未通过')
  if (pub.price === null || v.score === null) return result('暂不判断', '无统一估值')
  if (x.tradeRisk !== 'pass' || x.fundamentals !== 'pass')
    return result('暂不判断', '需要独立交易与基本面检查')
  if (pub.price === '估值过高' || (x.holding && pub.price === '估值偏高'))
    return result('复核风险', '估值风险需复核')
  if (pub.condition !== '完整') return result('观察', '存在分歧或证据不完整')
  const needTech =
    ['电子', '计算机', '通信'].includes(v.industry ?? '') || x.sector.trim() === '自动化设备'
  if (needTech || x.tech) {
    const t = x.tech
    if (!t || !t.available || t.code !== v.code || t.asOf !== v.asOf)
      return result('暂不判断', '缺少当日科技股现金流分析')
    if (!t.confirmed) return result('观察', '现金流、盈利、增速、时效或反向估值未通过')
  }
  if (x.holding) return result('持有', '已有仓位且通过维持条件')
  if (meetsPriceTest(v.score, pub.price)) return result('可考虑买入', '相对低估、评分及独立检查均通过')
  return result('观察', '未达到低估和65分的双重条件')
}
