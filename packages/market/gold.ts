import { markets, type GoldData, type Metal, type SymbolKey, type Rate, type Tick } from '../core/gold'
import type { Point } from '../core/types'
import { fetchURL } from './providers/transport'
const keys = Object.keys(markets) as SymbolKey[]
export const metals: Metal[] = ['au', 'xau', 'etf']
const shanghai = (time: number) => new Date(time + 28800000).toISOString().slice(0, 16).replace('T', ' ')
export function parseBars(key: SymbolKey, raw: string, now = Date.now()): Point[] {
  const d = JSON.parse(raw)?.data
  if (!d || d.market + '.' + d.code !== markets[key].id || !Array.isArray(d.klines))
    throw Error('行情代码不一致')
  // Only use completed bars. AU night trading may be stamped with the next trading date.
  const lag = key === 'au' ? 930 : key === 'etf' ? 900 : 1800
  const end = shanghai(now - lag * 60000).slice(0, 10)
  const bars: Point[] = d.klines
    .map((line: string) => {
      const x = line.split(',')
      return [x[0], Number(x[2])]
    })
    .filter(([day]: Point) => day <= end)
  if (
    bars.length < 240 ||
    bars.some(
      ([day, v], i) =>
        !/^\d{4}-\d\d-\d\d$/.test(day) ||
        !Number.isFinite(Date.parse(day)) ||
        !(v > 0 && Number.isFinite(v)) ||
        (i > 0 && day <= bars[i - 1][0]),
    )
  )
    throw Error('日线不完整')
  return bars.slice(key === 'usd' || key === 'cnh' ? -85 : -1000)
}
async function bars(key: SymbolKey) {
  return parseBars(
    key,
    await fetchURL(
      'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=' +
        markets[key].id +
        '&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57&klt=101&fqt=0&end=20500101&lmt=1250',
    ),
  )
}
async function tick(key: Metal): Promise<Tick> {
  const d = JSON.parse(
    await fetchURL(
      'https://push2.eastmoney.com/api/qt/stock/get?secid=' +
        markets[key].id +
        '&fields=f43,f44,f45,f46,f57,f58,f59,f60,f86,f124,f170',
    ),
  ).data
  if (
    !d ||
    d.f57 !== markets[key].id.split('.')[1] ||
    !(d.f43 > 0 && d.f60 > 0 && d.f86 > 0 && d.f86 * 1000 <= Date.now() + 60000) ||
    d.f59 !== markets[key].digits
  )
    throw Error('报价无效')
  return { value: d.f43 / 10 ** d.f59, previous: d.f60 / 10 ** d.f59, time: shanghai(d.f86 * 1000) }
}
let cachedGold: Tick | undefined
async function otherTick(key: Metal): Promise<Tick> {
  if (key === 'xau') {
    if (cachedGold && Date.now() - Date.parse(cachedGold.time.replace(' ', 'T') + ':00+08:00') < 90000)
      return cachedGold
    const q = JSON.parse(await fetchURL('https://api.gold-api.com/price/XAU'))
    const time = Date.parse(q.updatedAt)
    if (
      q.symbol !== 'XAU' ||
      q.currency !== 'USD' ||
      !Number.isFinite(q.price) ||
      q.price <= 0 ||
      !Number.isFinite(time) ||
      time > Date.now() + 60000 ||
      time < Date.now() - 86400000
    )
      throw Error('国际报价无效')
    cachedGold = { value: q.price, time: shanghai(time), source: 'Gold API' }
    return cachedGold
  }
  if (key === 'etf') {
    const q = (await fetchURL('https://qt.gtimg.cn/q=sh518880', 'gbk')).split('~')
    if (q[2] !== '518880' || !/^\d{14}$/.test(q[30]) || !(+q[3] > 0 && +q[4] > 0))
      throw Error('ETF 报价无效')
    const time = q[30].replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)..$/, '$1-$2-$3 $4:$5')
    if (time > shanghai(Date.now() + 60000)) throw Error('ETF 时间异常')
    return { value: +q[3], previous: +q[4], time, source: '腾讯证券' }
  }
  throw Error('国内现货报价未更新')
}
async function otherBars(key: SymbolKey, previous?: Point[]): Promise<Point[]> {
  if (key !== 'etf' && !(key === 'au' && typeof window === 'undefined')) throw Error('无可用备用日线')
  const raw = JSON.parse(
    await fetchURL(
      key === 'au'
        ? 'https://www.sge.com.cn/graph/Dailyhq?instid=Au99.99'
        : 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=sh518880,day,,,640,',
    ),
  )
  const rows = key === 'au' ? raw.time : raw.data.sh518880.day
  const [market, code] = markets[key].id.split('.')
  const klines = rows.map((r: unknown[]) => r.slice(0, 3).join(','))
  const s = parseBars(key, JSON.stringify({ data: { market, code, klines } }))
  if (key === 'au') return s
  const pivot = s[0]
  if (!previous?.some(([d, v]) => pivot[0] === d && Math.abs(v - pivot[1]) < 0.0001))
    throw Error('ETF 基准日不一致')
  return [...previous.filter(([d]) => d < pivot[0]), ...s].slice(-1000)
}
async function targetRates(): Promise<Rate[]> {
  const rates: Rate[] = JSON.parse(
    await fetchURL('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/90.json'),
  )
    .refRates.filter((r: Record<string, unknown>) => r.type === 'EFFR')
    .map((r: Record<string, unknown>) => ({
      date: r.effectiveDate,
      low: r.targetRateFrom,
      high: r.targetRateTo,
      eff: r.percentRate,
    }))
    .reverse()
  if (
    rates.length < 40 ||
    rates.some(
      (r, i) =>
        ![r.low, r.high, r.eff, Date.parse(r.date)].every(Number.isFinite) ||
        r.high < r.low ||
        (i > 0 && r.date <= rates[i - 1].date),
    )
  )
    throw Error('政策区间异常')
  return rates
}
async function tips(year: number) {
  const url =
    'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/' +
    year +
    '/all?type=daily_treasury_real_yield_curve&field_tdr_date_value=' +
    year +
    '&page&_format=csv'
  const [head, ...lines] = (await fetchURL(url)).split(/\r?\n/)
  if (!head.split(',')[3]?.includes('10 YR')) throw Error('实际利率字段不匹配')
  const results: Point[] = []
  for (const line of lines) {
    const fields = line.split(','),
      [m, d, y] = fields[0].split('/')
    if (Number(y) === year && fields[3] && Number.isFinite(+fields[3]))
      results.push([y + '-' + m + '-' + d, +fields[3]])
  }
  return results.reverse()
}
async function realYields() {
  const y = new Date().getUTCFullYear()
  let series = await tips(y)
  if (series.length < 35) series = [...(await tips(y - 1)), ...series]
  if (series.length < 22) throw Error('实际利率历史不足')
  return series.slice(-65)
}
export async function fetchGold(base?: GoldData): Promise<GoldData> {
  const out: GoldData = {
    series: { ...base?.series } as GoldData['series'],
    quotes: { ...base?.quotes },
    barSources: { ...base?.barSources },
    rates: base?.rates ?? [],
    real: base?.real ?? [],
    failed: [],
    at: 0,
  }
  async function load(name: string, fn: () => Promise<void>) {
    try {
      await fn()
    } catch (e) {
      if (!base) throw e
      out.failed.push(name)
    }
  }
  await Promise.all([
    ...keys.map((k) =>
      load(k, async () => {
        let source = '东方财富'
        const s = await bars(k).catch(() => {
          source = k === 'au' ? '上金所' : '腾讯证券'
          return otherBars(k, out.series[k])
        })
        if (s.at(-1)![0] < (out.series[k]?.at(-1)?.[0] ?? '')) throw Error('过旧')
        out.series[k] = s
        out.barSources![k] = source
      }),
    ),
    ...metals.map((k) =>
      load('tick-' + k, async () => {
        const q = await tick(k).catch(() => otherTick(k))
        if (q.time < (out.quotes[k]?.time ?? '')) throw Error('过旧')
        out.quotes[k] = q
      }),
    ),
    load('rates', async () => {
      const r = await targetRates()
      if (r.at(-1)!.date < (out.rates.at(-1)?.date ?? '')) throw Error('过旧')
      out.rates = r
    }),
    load('real', async () => {
      const r = await realYields()
      if (r.at(-1)![0] < (out.real.at(-1)?.[0] ?? '')) throw Error('过旧')
      out.real = r
    }),
  ])
  for (const k of metals)
    if ((out.quotes[k]?.time.slice(0, 10) ?? '') < out.series[k].at(-1)![0]) delete out.quotes[k]
  out.at = Date.now()
  return out
}
