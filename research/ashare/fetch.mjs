// Node 22+, curl. 公开数据仅缓存于参数指定的本地研究目录。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
const at = process.argv[2] || 'work/data'
const hold = process.argv[3] === 'holdout'
const extra = process.argv[3] === 'newbanks'
mkdirSync(at, { recursive: true })
const file = (name) => join(at, name + '.json')
const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'))
const save = (name, data) => writeFileSync(file(name), JSON.stringify(data))
async function query(reportName, columns, filter, sortColumns, pageSize = 10000) {
  const u =
    'https://datacenter-web.eastmoney.com/api/data/v1/get?' +
    new URLSearchParams({
      reportName,
      columns,
      filter,
      pageNumber: '1',
      pageSize: String(pageSize),
      sortTypes: '-1',
      sortColumns,
      source: 'WEB',
      client: 'WEB',
    })
  for (let k = 0; k < 4; k++) {
    await delay(220 + 1500 * k)
    try {
      const res = JSON.parse(
        execFileSync(
          process.platform === 'win32' ? 'curl.exe' : 'curl',
          ['--fail', '-sS', '--compressed', '--max-time', '35', u],
          {
            maxBuffer: 16 * 1024 * 1024,
          },
        ),
      )
      if (!res.result || res.result.pages > 1 || res.result.count !== res.result.data.length)
        throw Error('incomplete ' + res.message + ' ' + res.result?.count)
      return res
    } catch (e) {
      if (k === 3) throw e
    }
  }
}
const prices = 'RPT_VALUEANALYSIS_DET'
if (!existsSync(file('universe')))
  save(
    'universe',
    await query(
      prices,
      'SECURITY_CODE,SECURITY_NAME_ABBR,BOARD_NAME,TOTAL_MARKET_CAP,TRADE_DATE',
      "(TRADE_DATE='2020-12-31')",
      'TOTAL_MARKET_CAP',
      6000,
    ),
  )
const all = read('universe').result.data.filter(
  (x) => /^(60[0135]|68[89]|00[0123]|30[01])\d{3}$/.test(x.SECURITY_CODE) && x.TOTAL_MARKET_CAP > 0,
)
const by = Object.groupBy(all, (x) => x.BOARD_NAME)
const sample = []
for (const [sector, rows] of Object.entries(by)) {
  rows.sort(
    (a, b) => b.TOTAL_MARKET_CAP - a.TOTAL_MARKET_CAP || a.SECURITY_CODE.localeCompare(b.SECURITY_CODE),
  )
  const n = rows.length
  const picks = /银行|保险/.test(sector)
    ? rows
    : [...new Set([0, 1, Math.floor(n * 0.5), Math.floor(n * 0.75)])].map((i) => rows[i]).filter(Boolean)
  const other = [...new Set([rows[Math.floor(n * 0.25)], rows[Math.floor(n * 0.9)]])].filter(
    (r) => r && !picks.includes(r),
  )
  for (const r of hold ? other : picks)
    sample.push({ code: r.SECURITY_CODE, name: r.SECURITY_NAME_ABBR, sector })
}
if (extra) {
  if (!existsSync(file('universe22')))
    save(
      'universe22',
      await query(
        prices,
        'SECURITY_CODE,SECURITY_NAME_ABBR,BOARD_NAME,TOTAL_MARKET_CAP,TRADE_DATE',
        "(TRADE_DATE='2022-12-30')",
        'TOTAL_MARKET_CAP',
        6500,
      ),
    )
  sample.length = 0
  for (const r of read('universe22').result.data.filter(
    (r) => r.BOARD_NAME === '银行Ⅱ' && !all.some((a) => a.SECURITY_CODE === r.SECURITY_CODE),
  ))
    sample.push({ code: r.SECURITY_CODE, name: r.SECURITY_NAME_ABBR, sector: r.BOARD_NAME })
}
console.log(all.length, Object.keys(by).length, sample.length)
save('sample', sample)
const daily = 'SECURITY_CODE,TRADE_DATE,CLOSE_PRICE,CHANGE_RATE,PE_TTM,PB_MRQ,PCF_OCF_TTM,PS_TTM'
const fin =
  'SECURITY_CODE,REPORTDATE,NOTICE_DATE,PARENT_NETPROFIT,WEIGHTAVG_ROE,SJLTZ,YSTZ,MGJYXJJE,BASIC_EPS,BPS'
if (process.argv[3] !== 'bank')
  for (const type of ['f', 'd']) {
    const isD = type === 'd',
      group = isD ? 4 : 10,
      columns = isD ? daily : fin
    const todo = [...sample.map((x) => x.code), ...((hold || extra) && isD ? ['601398'] : [])].filter(
      (c) => !existsSync(file(type + c)),
    )
    for (let i = 0; i < todo.length; i += group) {
      const codes = todo.slice(i, i + group)
      const filter =
        '(SECURITY_CODE in (' +
        codes.map((c) => '"' + c + '"').join(',') +
        '))' +
        (isD ? "(TRADE_DATE<='2026-12-18')" : "(REPORTDATE>='2016-01-01')(REPORTDATE<='2026-12-18')")
      try {
        const data = (
          await query(
            isD ? prices : 'RPT_LICO_FN_CPD',
            columns,
            filter,
            isD ? 'TRADE_DATE' : 'REPORTDATE',
            isD ? 10000 : 500,
          )
        ).result.data
        for (const code of codes) {
          const table = data
            .filter((r) => r.SECURITY_CODE === code)
            .map((r) =>
              columns
                .split(',')
                .slice(1)
                .map((c) => (c.endsWith('DATE') ? (r[c]?.slice(0, 10) ?? null) : r[c])),
            )
            .reverse()
          if (table.length) save(type + code, table)
          else console.log('missing', type, code)
        }
      } catch (e) {
        console.log('error', codes, e.message.slice(0, 120))
      }
      if (i % (group * 10) === 0) console.log(type, i, todo.length)
    }
  }
const bc =
  'SECURITY_CODE,REPORT_DATE,NOTICE_DATE,UPDATE_DATE,NONPERLOAN,BLDKBBL,HXYJBCZL,NET_INTEREST_MARGIN'
for (const { code, sector } of sample) {
  if (!/银行/.test(sector) || existsSync(file('b' + code))) continue
  const id = code + (code[0] === '6' ? '.SH' : '.SZ')
  const data = (
    await query(
      'RPT_F10_FINANCE_MAINFINADATA',
      'ALL',
      '(SECUCODE="' + id + "\")(REPORT_DATE>='2016-01-01')(REPORT_DATE<='2026-12-18')",
      'REPORT_DATE',
      50,
    )
  ).result.data
  if (!data.length || data.some((x) => x.SECURITY_CODE !== code)) throw Error(code)
  save(
    'b' + code,
    data
      .map((r) =>
        bc
          .split(',')
          .slice(1)
          .map((c) => (c.endsWith('DATE') ? (r[c]?.slice(0, 10) ?? null) : r[c])),
      )
      .reverse(),
  )
}
