import { writeFileSync } from 'node:fs'
const date = process.argv[2]
if (!/^\d{4}-\d\d-\d\d$/.test(date)) throw Error('传入交易日 YYYY-MM-DD')
const url =
  'https://datacenter-web.eastmoney.com/api/data/v1/get?' +
  new URLSearchParams({
    reportName: 'RPT_VALUEANALYSIS_DET',
    columns: 'SECURITY_CODE,SECURITY_NAME_ABBR,TRADE_DATE',
    filter: "(TRADE_DATE='" + date + "')",
    sortColumns: 'SECURITY_CODE',
    sortTypes: '1',
    pageSize: '7000',
    pageNumber: '1',
    source: 'WEB',
    client: 'WEB',
  })
const { result } = await (await fetch(url, { signal: AbortSignal.timeout(25000) })).json()
if (!result || result.count !== result.data.length || result.count < 4000)
  throw Error('目录不完整 ' + result?.count + ' ' + result?.pages)
const names = Object.fromEntries(
  result.data
    .filter(
      (x) =>
        /^(?:60[0135]|68[89]|00[0123]|30[01]|920)\d{3}$/.test(x.SECURITY_CODE) &&
        x.SECURITY_NAME_ABBR &&
        x.TRADE_DATE.startsWith(date),
    )
    .map((x) => [x.SECURITY_CODE, x.SECURITY_NAME_ABBR]),
)
console.log(date, Object.keys(names).length, names['600519'], names['000001'])
if (Object.keys(names).length < 4000) throw Error('缺少有效简称')
writeFileSync('packages/market/data/name-index.json', JSON.stringify({ date, names }) + '\n')
