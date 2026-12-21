import { reviewSecurity, companyReview, statementColumns, toStatements } from '../core/security-review'
import type { IndustrySnapshot } from '../core/industry-value'
import { em, stockRE } from './providers/sources'

export function validDate(day: unknown): day is string {
  return (
    typeof day === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  )
}

// 单股详情才取三张报表。总市值直接读当日估值记录的人民币元字段。
export async function fetchTechnologyInputs(code: string, day: string) {
  if (!stockRE.test(code) || !validDate(day)) throw Error('证券或交易日无效')
  const report = (k: keyof typeof statementColumns, name: string) =>
    em(
      code,
      'RPT_F10_FINANCE_' + name,
      'REPORT_DATE',
      24,
      [
        'SECURITY_CODE',
        'REPORT_DATE',
        'NOTICE_DATE',
        'UPDATE_DATE',
        'CURRENCY',
        ...statementColumns[k],
      ].join(','),
    )
  const [daily, income, cash, balance] = await Promise.all([
    em(
      code,
      'RPT_VALUEANALYSIS_DET',
      'TRADE_DATE',
      1,
      'SECURITY_CODE,TRADE_DATE,CLOSE_PRICE,PS_TTM,TOTAL_MARKET_CAP',
      day,
    ),
    report('income', 'GINCOME'),
    report('cash', 'GCASHFLOW'),
    report('balance', 'GBALANCE'),
  ])
  const row = daily[0]
  if (
    row.TRADE_DATE?.slice(0, 10) !== day ||
    !(+row.TOTAL_MARKET_CAP > 0) ||
    !Number.isFinite(+row.TOTAL_MARKET_CAP)
  )
    throw Error('缺少同日市值')
  return {
    code,
    date: day,
    close: +row.CLOSE_PRICE,
    ps: row.PS_TTM == null ? null : +row.PS_TTM,
    marketCap: +row.TOTAL_MARKET_CAP,
    reports: toStatements(code, { income, cash, balance }),
  }
}
export type TechnologyInputs = Awaited<ReturnType<typeof fetchTechnologyInputs>>
function verifyInputs(s: IndustrySnapshot, day: string, x: TechnologyInputs) {
  if (
    s.code !== x.code ||
    s.date !== day ||
    x.date !== day ||
    s.current[0] !== day ||
    s.close !== x.close ||
    s.current[4] !== x.ps ||
    x.reports.code !== s.code
  )
    throw Error('证券、收盘日、收盘价或市销率与估值记录不一致')
}
export function checkCompany(s: IndustrySnapshot, day: string, x: TechnologyInputs) {
  verifyInputs(s, day, x)
  return companyReview(s, day, x)
}

export function reviewTechnology(s: IndustrySnapshot, day: string, x: TechnologyInputs) {
  verifyInputs(s, day, x)
  return reviewSecurity(s, day, x).technology
}
