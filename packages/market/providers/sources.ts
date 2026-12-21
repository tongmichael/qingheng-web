import type { Multiple, BankReport, IndustrySnapshot } from '../../core/industry-value'
import type { Asset, Point, Quote } from '../../core/types'
import { fetchURL, iso } from './transport'
import { dividend } from './indicator'
export const stockRE = /^(?:60[0135]|68[89]|00[0123]|30[01]|920)\d{3}$/
function today() {
  return new Date(Date.now() + 28800000).toISOString().slice(0, 10)
}
function number(x: unknown) {
  return x == null || x === '' || !Number.isFinite(+x) ? null : +x
}
function clean(v: unknown) {
  return String(v || '')
    .replace(/[^\u3400-\u9fff0-9A-Za-z .·ⅡⅢ*()-]/g, '')
    .slice(0, 40)
}
export async function em(
  code: string,
  reportName: string,
  sortColumns: string,
  pageSize: number,
  columns = 'ALL',
  day?: string,
) {
  if (!stockRE.test(code) || (day !== undefined && !/^\d{4}-\d\d-\d\d$/.test(day)))
    throw Error('证券或日期无效')
  const qs = new URLSearchParams({
    reportName,
    columns,
    filter: reportName.startsWith('RPT_F10_FINANCE_')
      ? '(SECUCODE="' +
        code +
        (code.startsWith('6') ? '.SH' : code.startsWith('92') ? '.BJ' : '.SZ') +
        '")'
      : '(SECURITY_CODE="' + code + '")' + (day ? "(TRADE_DATE='" + day + "')" : ''),
    pageNumber: '1',
    pageSize: String(pageSize),
    sortTypes: '-1',
    sortColumns,
    source: 'WEB',
    client: 'WEB',
  })
  let r: Record<string, string>[] = JSON.parse(
    await fetchURL('https://datacenter-web.eastmoney.com/api/data/v1/get?' + qs),
  ).result?.data
  if (!r?.length || r.some((x) => x.SECURITY_CODE !== code)) throw Error('无匹配财务数据')
  return r
}
export async function quotes(tickers: string[]) {
  let text = await fetchURL('https://qt.gtimg.cn/q=' + tickers.join(','), 'gbk'),
    obj: Record<string, Quote> = {}
  for (const m of text.matchAll(/v_((?:sh|sz|bj)\d{6})="([^"]+)"/g)) {
    let a = m[2].split('~')
    if (+a[3] > 0 && /^\d{14}$/.test(a[30]) && a[2] === m[1].slice(2))
      obj[m[1]] = {
        code: a[2],
        date: iso(a[30]),
        time: a[30].slice(8, 10) + ':' + a[30].slice(10, 12),
        name: clean(a[1]),
        close: +a[3],
        change: number(a[32]),
        top: number(a[33]),
        bottom: number(a[34]),
        turn: number(a[38]),
        volume: number(a[36]),
        cap: number(a[45]),
        dy: number(a[64]),
        pb: number(a[46]),
        pe: number(a[39]),
        open: number(a[5]),
      }
  }
  return obj
}
export function distribution(history: Asset['pes'], value: number | null) {
  let a = history
    .map((x) => x[1])
    .filter((x): x is number => x !== null && x > 0 && Number.isFinite(x))
    .sort((a, b) => a - b)
  // 日 PE 分位只用于图表。缺少正样本不阻断行情和按行业计算的月度估值。
  if (a.length < 120 || value == null || !(value > 0) || !Number.isFinite(value))
    return { rank: null, p20: null, p50: null, p80: null, days: a.length }
  let q = (v: number) => a[Math.floor((a.length - 1) * v)]
  return {
    rank: (a.filter((x) => x <= value).length * 100) / a.length,
    p20: q(0.2),
    p50: q(0.5),
    p80: q(0.8),
    days: a.length,
  }
}
function valid(ds: Point[]) {
  if (
    ds.length < 241 ||
    ds.some(
      ([d, v], i) =>
        !/^\d{4}-\d\d-\d\d$/.test(d) || !(v > 0) || !Number.isFinite(v) || (i && d <= ds[i - 1][0]),
    )
  )
    throw Error('有效日线不足 241 条或日期错位')
}
function applyQuote(series: Point[], q?: Quote | null) {
  if (!q || q.date < series.at(-1)![0]) return
  let row: Point = [q.date, q.close]
  if (q.date === series.at(-1)![0]) series[series.length - 1] = row
  else series.push(row)
}
export async function getIndex(o: Asset, q?: Quote): Promise<Asset> {
  const until = today().replaceAll('-', ''),
    since = +until.slice(0, 4) - 3 + until.slice(4)
  let ds: Record<string, string>[] = JSON.parse(
    await fetchURL(
      'https://www.csindex.com.cn/csindex-home/perf/index-perf?indexCode=' +
        o.code +
        '&startDate=' +
        since +
        '&endDate=' +
        until,
    ),
  ).data
  if (!Array.isArray(ds) || ds.some((v) => v.indexCode !== o.code)) throw Error('指数不匹配')
  ds.sort((a, b) => String(a.tradeDate).localeCompare(String(b.tradeDate)))
  let series: Point[] = ds.map((x) => [iso(x.tradeDate), +x.close]),
    pes: Asset['pes'] = ds.map((x) => [iso(x.tradeDate), number(x.peg)])
  valid(series)
  const pe = pes.at(-1)![1],
    peDate = pes.at(-1)![0]
  if (!pe) throw Error('指数估值缺失')
  applyQuote(series, q)
  const [date, close] = series.at(-1)!

  const income = await dividend(o.code).catch(() => null)
  return {
    ...o,
    date,
    close,
    pe,
    peDate,
    pbDate: o.pbDate,
    ref: o.ref,
    ...(income && income.ref >= o.ref ? income : {}),
    series,
    pes,
    ...distribution(pes, pe),
    quote: q?.date === date ? q : null,
    fallback: false,
  }
}
export const ticker = (c: string) => (c.startsWith('6') ? 'sh' : c.startsWith('92') ? 'bj' : 'sz') + c
export async function priceOnly<T extends { series: Point[]; date: string; code: string }>(
  o: T,
  q: Quote,
) {
  let series = o.series.slice()
  if (q.date < o.date) throw Error('行情日期过早')
  if (q.date > o.date) {
    const id = 'sh' + o.code
    const day: string[][] = JSON.parse(
      await fetchURL('https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=' + id + ',day,,,300,'),
    ).data[id].day
    series = day.map((x) => [x[0], +x[2]])
    valid(series)
  }
  applyQuote(series, q)
  return { ...o, series, date: q.date, close: q.close, quote: q, quoteOnly: true, fallback: false }
}
type RawRow = Record<string, unknown>
// Preserve true month ends before display-series sampling. PCF precedes PS in the provider tuple.
export function valuationRows(
  code: string,
  sector: string,
  name: string,
  ordered: RawRow[],
  bank: BankReport[] = [],
): IndustrySnapshot[] {
  const multiple = (x: RawRow): Multiple => [
    String(x.TRADE_DATE).slice(0, 10),
    number(x.PE_TTM),
    number(x.PB_MRQ),
    number(x.PCF_OCF_TTM),
    number(x.PS_TTM),
  ]
  const months = new Map<string, Multiple>()
  const selected: IndustrySnapshot[] = []
  for (const [i, x] of ordered.entries()) {
    const row = multiple(x),
      date = row[0],
      month = date.slice(0, 7)
    if (i >= ordered.length - 2)
      selected.push({
        code,
        sector,
        date,
        close: Number(x.CLOSE_PRICE),
        current: row,
        history: [...months]
          .filter(([m]) => m < month)
          .slice(-36)
          .map(([, r]) => r),
        bank,
        riskWarning: /^(?:S?\*?ST|退市)|退$/i.test(name),
      })
    months.set(month, row)
  }
  return selected
}
async function bankHistory(code: string): Promise<BankReport[]> {
  const rows = await em(code, 'RPT_F10_FINANCE_MAINFINADATA', 'REPORT_DATE', 16)
  return rows.map((r) => [
    String(r.REPORT_DATE).slice(0, 10),
    String(r.NOTICE_DATE).slice(0, 10),
    String(r.UPDATE_DATE).slice(0, 10),
    number(r.NONPERLOAN),
    number(r.BLDKBBL),
    number(r.HXYJBCZL),
    number(r.NET_INTEREST_MARGIN),
  ])
}
export async function getStock(
  code: string,
  q?: Quote | null,
  o?: Asset,
  cutoff?: string,
): Promise<Asset> {
  if (!stockRE.test(code)) throw Error('请输入沪深 A 股或 920 开头的北交所股票代码')
  let [a, f] = await Promise.all([
    em(code, 'RPT_VALUEANALYSIS_DET', 'TRADE_DATE', 750).catch(() => []),
    em(code, 'RPT_LICO_FN_CPD', 'REPORTDATE', 14).catch(() => []),
  ])
  if (cutoff) {
    q = null
    a = a.filter((r) => r.TRADE_DATE.slice(0, 10) <= cutoff)
    f = f.filter((r) => r.NOTICE_DATE && r.NOTICE_DATE.slice(0, 10) <= cutoff)
  }
  if (!a.length && !q) throw Error('代码无效或行情服务暂不可用')
  a.reverse()
  let series = a.map((x): Point => [x.TRADE_DATE.slice(0, 10), +x.CLOSE_PRICE]).filter((x) => x[1] > 0)
  valid(series)
  let pes: Asset['pes'] = a.map((x) => [x.TRADE_DATE.slice(0, 10), number(x.PE_TTM)])
  const v = a.at(-1),
    date0 = v!.TRADE_DATE.slice(0, 10)
  if (q && date0 && q.date < date0) q = null
  applyQuote(series, q)
  valid(series)
  let [date, close] = series.at(-1)!

  const pe = q && q.date > date0 ? q.pe : (number(v?.PE_TTM) ?? q?.pe ?? null),
    pb = q && q.date > date0 ? q.pb : (number(v?.PB_MRQ) ?? q?.pb ?? null),
    dy = q?.dy != null && q.dy >= 0 ? q.dy : null
  const sector = clean(v?.BOARD_NAME || f[0]?.BOARD_NAME),
    group = o?.group || (/银行/.test(sector) ? '银行' : '个股')
  const name = clean(v?.SECURITY_NAME_ABBR || f[0]?.SECURITY_NAME_ABBR || q?.name) || code
  const bank = /银行/.test(sector) ? await bankHistory(code).catch(() => []) : []
  let reports = f
    .filter((r) => /^\d{4}-\d\d-\d\d/.test(r.REPORTDATE))
    .map((r) => ({
      date: r.REPORTDATE.slice(0, 10),
      notice: (r.NOTICE_DATE || '').slice(0, 10).replace(/[^\d-]/g, ''),
      revenue: number(r.TOTAL_OPERATE_INCOME),
      profit: number(r.PARENT_NETPROFIT),
      roe: number(r.WEIGHTAVG_ROE),
      growth: number(r.SJLTZ),
      sales: number(r.YSTZ),
      cash: number(r.MGJYXJJE),
      eps: number(r.BASIC_EPS),
      margin: number(r.XSMLL),
    }))
  return {
    code,
    group,
    name,
    valuationRows: valuationRows(code, sector, name, a, bank),
    sector,
    etf: '',
    date,
    close,
    series,
    pe,
    pb,
    dy,
    pes,
    peDate: date0,
    pbDate: date0,
    quoteOnly: date0 !== date || number(v?.CLOSE_PRICE) !== close,
    ref: q?.date || date0,
    quote: q || null,
    reports,
    ...distribution(pes, pe),
    fallback: false,
  }
}
