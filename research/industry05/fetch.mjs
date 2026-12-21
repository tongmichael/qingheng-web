import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as pause } from 'node:timers/promises'
import { industryOf } from '../../packages/core/industry-value.ts'
const curl = promisify(execFile)
const root = process.argv[2],
  dir = join(root, 'finance05')
mkdirSync(dir, { recursive: true })
const codes = ['data', 'holdout']
  .flatMap((k) => JSON.parse(readFileSync(join(root, k, 'sample.json'))))
  .filter((x) => !['银行', '保险', '非银金融', '房地产'].includes(industryOf(x.sector)))
  .map((x) => x.code)
const fields = {
  c: 'NETCASH_OPERATE,CONSTRUCT_LONG_ASSET',
  i: 'TOTAL_OPERATE_INCOME,OPERATE_COST,OPERATE_PROFIT,FINANCE_EXPENSE,PARENT_NETPROFIT,RESEARCH_EXPENSE,DEDUCT_PARENT_NETPROFIT',
  b: 'MONETARYFUNDS,SHORT_LOAN,LONG_LOAN,BOND_PAYABLE,NONCURRENT_LIAB_1YEAR,LEASE_LIAB,MINORITY_EQUITY,TOTAL_PARENT_EQUITY,SHORT_BOND_PAYABLE',
}
const names = { c: 'GCASHFLOW', i: 'GINCOME', b: 'GBALANCE' }
const file = (t, x) => join(dir, t + x + '.json')
const jobs = []
for (const t in fields) {
  for (const x of codes) {
    const old = join(root, 'tech', t + x + '.json')
    if (existsSync(old) && !existsSync(file(t, x))) copyFileSync(old, file(t, x))
  }
  const todo = codes.filter((x) => !existsSync(file(t, x)))
  for (let i = 0; i < todo.length; i += 10) jobs.push([t, todo.slice(i, i + 10)])
}
console.log('companies', codes.length, 'batches', jobs.length)
let done = 0
async function worker() {
  while (jobs.length) {
    const [t, a] = jobs.shift()
    const columns = 'SECURITY_CODE,REPORT_DATE,NOTICE_DATE,UPDATE_DATE,' + fields[t]
    const filter =
      '(SECUCODE in (' +
      a.map((c) => '"' + c + (c.startsWith('6') ? '.SH' : '.SZ') + '"').join(',') +
      "))(REPORT_DATE>='2016-01-01')(REPORT_DATE<='2026-12-18')"
    const url =
      'https://datacenter-web.eastmoney.com/api/data/v1/get?' +
      new URLSearchParams({
        reportName: 'RPT_F10_FINANCE_' + names[t],
        columns,
        filter,
        pageNumber: '1',
        pageSize: '500',
        sortTypes: '-1',
        sortColumns: 'REPORT_DATE',
        source: 'WEB',
        client: 'WEB',
      })
    for (let i = 0; i < 4; i++) {
      await pause(320 + i * 2000)
      try {
        const { stdout } = await curl(
          process.platform === 'win32' ? 'curl.exe' : 'curl',
          ['--fail', '-sS', '--compressed', '--max-time', '25', url],
          { maxBuffer: 8 * 1024 * 1024 },
        )
        const { result } = JSON.parse(stdout)
        if (!result || result.pages > 1 || result.count !== result.data.length)
          throw Error('incomplete ' + result?.pages + ' ' + result?.count)
        for (const x of a) {
          const rows = result.data
            .filter((r) => r.SECURITY_CODE === x)
            .map((r) =>
              columns
                .split(',')
                .slice(1)
                .map((k) => (k.endsWith('DATE') ? (r[k]?.slice(0, 10) ?? null) : r[k])),
            )
            .reverse()
          if (!rows.length) console.log('no report', t, x)
          writeFileSync(file(t, x), JSON.stringify(rows))
        }
        if (++done % 10 === 0) console.log(done)
        break
      } catch (e) {
        if (i === 3) {
          console.log('error', t, a, e.message.slice(0, 80))
          process.exitCode = 1
        }
      }
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()])
