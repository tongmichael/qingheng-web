// Node 22+, curl. 公开数据仅缓存于参数指定的本地研究目录。
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
const at = process.argv[2] || 'work/tech'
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
const report = 'RPT_VALUEANALYSIS_DET',
  cutoff = '2026-12-18'
if (!existsSync(file('universe')))
  save(
    'universe',
    await query(
      report,
      'SECURITY_CODE,SECURITY_NAME_ABBR,BOARD_NAME,TOTAL_MARKET_CAP,TRADE_DATE',
      "(TRADE_DATE='2020-12-31')",
      'TOTAL_MARKET_CAP',
      6000,
    ),
  )
const sectors =
  '半导体 光学光电子 元件 消费电子 电子化学品Ⅱ 其他电子Ⅱ 计算机设备 软件开发 IT服务Ⅱ 通信设备 通信服务 自动化设备'.split(
    ' ',
  )
const sample = []
for (const sector of sectors) {
  const list = read('universe').result.data.filter(
    (r) =>
      r.BOARD_NAME === sector &&
      /^(60[0135]|68[89]|00[0123]|30[01])\d{3}$/.test(r.SECURITY_CODE) &&
      r.TOTAL_MARKET_CAP > 0,
  )
  list.sort(
    (a, b) => b.TOTAL_MARKET_CAP - a.TOTAL_MARKET_CAP || a.SECURITY_CODE.localeCompare(b.SECURITY_CODE),
  )
  if (list.length < 20) throw Error(sector)
  for (let i = 0; i < 20; i++) {
    const r = list[Math.floor((i * list.length) / 20)]
    sample.push({
      sector,
      code: r.SECURITY_CODE,
      name: r.SECURITY_NAME_ABBR,
      bucket: i % 4 === 2 ? 'check' : 'primary',
    })
  }
}
save('sample', sample)
console.log('universe', sample.length)
const fields = {
  c: 'NETCASH_OPERATE,CONSTRUCT_LONG_ASSET',
  i: 'TOTAL_OPERATE_INCOME,OPERATE_COST,OPERATE_PROFIT,FINANCE_EXPENSE,PARENT_NETPROFIT,RESEARCH_EXPENSE,DEDUCT_PARENT_NETPROFIT',
  b: 'MONETARYFUNDS,SHORT_LOAN,LONG_LOAN,BOND_PAYABLE,NONCURRENT_LIAB_1YEAR,LEASE_LIAB,MINORITY_EQUITY,TOTAL_PARENT_EQUITY,SHORT_BOND_PAYABLE',
}
const codes = [...new Set([...sample.map((r) => r.code), '002384', '600588', '688981', '300615'])]
const daily =
  'SECURITY_CODE,TRADE_DATE,CLOSE_PRICE,CHANGE_RATE,PE_TTM,PB_MRQ,PCF_OCF_TTM,PS_TTM,TOTAL_MARKET_CAP,TOTAL_SHARES'
const fin = 'SECURITY_CODE,REPORT_DATE,NOTICE_DATE,UPDATE_DATE,'
const names = { i: 'GINCOME', c: 'GCASHFLOW', b: 'GBALANCE' }
if (!existsSync(file('calendar')))
  save(
    'calendar',
    (
      await query(
        report,
        'SECURITY_CODE,TRADE_DATE',
        '(SECURITY_CODE="601398")(TRADE_DATE<=\'2026-12-18\')',
        'TRADE_DATE',
        3000,
      )
    ).result.data
      .map((r) => [r.TRADE_DATE.slice(0, 10)])
      .reverse(),
  )
for (const type of ['c', 'i', 'b', 'd']) {
  const isD = type === 'd',
    n = isD ? 4 : 10,
    columns = isD ? daily : fin + fields[type]
  const todo = codes.filter((c) => !existsSync(file(type + c)))
  for (let i = 0; i < todo.length; i += n) {
    const chunk = todo.slice(i, i + n)
    const ticker = (c) => (isD ? c : c + (c.startsWith('6') ? '.SH' : '.SZ'))
    const filter =
      '(' +
      (isD ? 'SECURITY_CODE' : 'SECUCODE') +
      ' in (' +
      chunk.map((c) => '"' + ticker(c) + '"').join(',') +
      '))' +
      (isD ? "(TRADE_DATE<='2026-12-18')" : "(REPORT_DATE>='2016-01-01')(REPORT_DATE<='2026-12-18')")
    try {
      const rows = (
        await query(
          isD ? report : 'RPT_F10_FINANCE_' + names[type],
          columns,
          filter,
          isD ? 'TRADE_DATE' : 'REPORT_DATE',
          isD ? 10000 : 500,
        )
      ).result.data
      for (const code of chunk) {
        const data = rows
          .filter((r) => r.SECURITY_CODE === code)
          .map((r) =>
            columns
              .split(',')
              .slice(1)
              .map((k) => (k.endsWith('DATE') ? (r[k]?.slice(0, 10) ?? null) : r[k])),
          )
          .reverse()
        if (data.length) save(type + code, data)
        else console.log('missing', type, code)
      }
    } catch (e) {
      console.error(type, chunk, e.message.slice(0, 120))
      process.exitCode = 1
    }
    if (i % (10 * n) === 0) console.log(type, i, todo.length)
  }
}
