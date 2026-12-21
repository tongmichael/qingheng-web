import { industryOf, industryValue, type IndustrySnapshot } from './industry-value'
import { statementStudy, technologyStudy, techProfile, type Statements, type Filing } from './tech-dcf'
import { priceLabel, ratingTags, type ActionInput } from './rating-tags'

type Row = Record<string, unknown>
export const statementColumns = {
  income: [
    'TOTAL_OPERATE_INCOME',
    'OPERATE_COST',
    'OPERATE_PROFIT',
    'FINANCE_EXPENSE',
    'PARENT_NETPROFIT',
    'RESEARCH_EXPENSE',
    'DEDUCT_PARENT_NETPROFIT',
  ],
  cash: ['NETCASH_OPERATE', 'CONSTRUCT_LONG_ASSET'],
  balance: [
    'MONETARYFUNDS',
    'SHORT_LOAN',
    'LONG_LOAN',
    'BOND_PAYABLE',
    'NONCURRENT_LIAB_1YEAR',
    'LEASE_LIAB',
    'MINORITY_EQUITY',
    'TOTAL_PARENT_EQUITY',
    'SHORT_BOND_PAYABLE',
  ],
} as const
function number(x: unknown) {
  if ((typeof x !== 'number' && typeof x !== 'string') || String(x).trim() === '') return null
  return Number.isFinite(+x) ? +x : null
}
export function toStatements(
  code: string,
  data: Record<keyof typeof statementColumns, readonly Row[]>,
): Statements {
  const convert = (k: keyof typeof statementColumns): Filing[] =>
    data[k].map((r) => {
      if (String(r.SECURITY_CODE) !== code) throw Error('报表证券代码不一致')
      if (r.CURRENCY != null && r.CURRENCY !== 'CNY') throw Error('仅支持人民币报表')
      return [
        String(r.REPORT_DATE).slice(0, 10),
        String(r.NOTICE_DATE).slice(0, 10),
        String(r.UPDATE_DATE).slice(0, 10),
        ...statementColumns[k].map((key) => number(r[key])),
      ]
    })
  return { code, income: convert('income'), cash: convert('cash'), balance: convert('balance') }
}
// marketCap 必须来自同交易日、同一证券的 TOTAL_MARKET_CAP（人民币元）。
export function reviewSecurity(
  s: IndustrySnapshot,
  day: string,
  extra?: { code: string; date: string; marketCap: number; reports: Statements },
) {
  const valuation = industryValue(s, day)
  const technology =
    techProfile(s.sector) && extra && extra.code === s.code && extra.date === day
      ? technologyStudy({ ...s, marketCap: extra.marketCap, ps: s.current?.[4] }, extra.reports, day)
      : null
  return { valuation, labels: priceLabel(valuation), technology, sector: s.sector }
}
export function personalTags(
  review: ReturnType<typeof reviewSecurity>,
  x: Omit<ActionInput, 'tech' | 'sector'>,
) {
  return ratingTags(review.valuation, {
    ...x,
    sector: review.sector,
    tech: review.technology ?? undefined,
  })
}

export function qualityScope(sector: string) {
  const industry = industryOf(sector)
  if (industry === '银行') return 'bank'
  if (!industry || ['非银金融', '保险', '房地产'].includes(industry)) return null
  return 'corporate'
}
export function companyReview(
  s: IndustrySnapshot,
  day: string,
  extra: { code: string; date: string; marketCap: number; reports: Statements },
) {
  if (
    qualityScope(s.sector) !== 'corporate' ||
    extra.code !== s.code ||
    extra.reports.code !== s.code ||
    s.date !== day ||
    extra.date !== day ||
    s.current?.[0] !== day ||
    s.fallback ||
    s.quoteOnly ||
    s.riskWarning
  )
    throw Error('证券、行业或日期不一致，无法核查')
  const info = statementStudy(extra.reports, day)
  if (!info.available) throw Error(info.reason)
  const technology = reviewSecurity(s, day, extra).technology
  return {
    code: s.code,
    date: day,
    sector: s.sector,
    close: s.close,
    ps: s.current[4],
    period: info.d,
    quality: info.quality,
    stale: info.stale,
    technology,
  }
}
export type CompanyReview = ReturnType<typeof companyReview>
