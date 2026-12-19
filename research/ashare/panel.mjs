// Node 24. Data directory contains output from fetch.mjs. No network in this step.
import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs'
import { join } from 'node:path'
import { rateStock } from '../../packages/core/valuation.ts'
import { industryValue, industryOf, earningsSupport } from '../../packages/core/industry-value.ts'
const dir = process.argv[2] || 'work/data'
const src = (n) => JSON.parse(read(join(dir, n + '.json'), 'utf8'))
const sample = src('sample'),
  cutoff = '2026-12-18',
  periods = [21, 63, 126, 252, 504]
const days = src('d601398')
  .map((x) => x[0])
  .filter((d) => d <= cutoff)
const start = existsSync(join(dir, 'universe22.json')) ? '2023-01-01' : '2021-01-01'
const monthEnds = days.flatMap((d, i) =>
  d >= start && days[i + 1] && d.slice(0, 7) !== days[i + 1].slice(0, 7) ? [i] : [],
)
const banks = ['600036', '601398', '601288', '601939', '601988', '601328']
const out = [],
  audit = [],
  info = {
    cutoff,
    periods,
    stocks: sample.length,
    months: monthEnds.length,
    days: days.length,
    daily: 0,
    missing: 0,
    entryBlocked: 0,
    delisted: 0,
    entries: 0,
    full: 0,
    limited: 0,
    unavailable: 0,
    bankAdjust: 0,
    bankTotal: 0,
    old: 0,
    oldConflict: 0,
    oldBank: 0,
    oldBankConflict: 0,
  }
const mult = (r) => [r[0], r[3], r[4], r[5], r[6]]
for (const x of sample) {
  const { code, sector } = x
  const industry = industryOf(sector)
  if (!industry) throw Error(sector)
  const rows = src('d' + code).filter((r) => r[0] <= cutoff)
  info.daily += rows.length
  const ix = new Map(rows.map((r, i) => [r[0], i]))
  if (
    ix.size !== rows.length ||
    rows.some(
      (r, i) =>
        (i && rows[i - 1][0] >= r[0]) || (r[0] >= '2021' && (!Number.isFinite(r[2]) || r[2] <= -100)),
    )
  )
    throw Error('invalid ' + code)
  const bank = industry === '银行' ? src('b' + code) : []
  const fin = existsSync(join(dir, 'f' + code + '.json'))
    ? src('f' + code).map(([date, notice, profit, roe, growth, sales, cash, eps]) => ({
        date,
        notice,
        profit,
        roe,
        growth,
        sales,
        cash,
        eps,
      }))
    : []
  const mon = new Map()
  for (const r of rows) mon.set(r[0].slice(0, 7), mult(r))
  const hist = [...mon.values()]
  const wealth = []
  for (const r of rows) wealth.push((wealth.at(-1) ?? 1) * (1 + (r[2] ?? 0) / 100))
  const at = (i) => {
    const date = days[i],
      j = ix.get(date)
    if (j === undefined) return null
    const row = rows[j],
      close = row[1],
      pe = row[3],
      pb = row[4]
    const history = hist.filter((z) => z[0].slice(0, 7) < date.slice(0, 7)).slice(-36)
    const input = { code, sector, date, close, current: mult(row), history, bank }
    const v2 = industryValue(input, date)
    const v1 = rateStock(
      {
        code,
        sector,
        group: '个股',
        name: '样本股',
        date,
        close,
        pe,
        pb,
        peDate: date,
        quote: { date, time: '15:01', close },
        pes: history.map((z) => [z[0], z[1]]),
        reports: fin,
      },
      date,
    )
    const simple = (k, cur) => {
      const a = history
          .map((z) => z[k])
          .filter((t) => t > 0)
          .sort((a, b) => a - b),
        n = a.length
      return n >= 18 && cur > 0
        ? 100 / (1 + (cur / ((a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2)) ** 4)
        : null
    }
    return {
      input,
      v2,
      v1,
      peOnly: simple(1, pe),
      pbOnly: simple(2, pb),
      noCredit: industry === '银行' ? industryValue({ ...input, bank: [] }, date).score : null,
    }
  }
  if (banks.includes(code)) {
    const { input, v2, v1 } = at(days.length - 1)
    const annual = fin.filter((f) => f.notice < cutoff && f.date.endsWith('12-31')).slice(-2)
    const roe = (annual[0].roe + annual[1].roe) / 2,
      pb = input.current[2],
      g = 2.5
    audit.push({
      code,
      name: x.name,
      pb,
      roe,
      implied: g + (roe - g) / pb,
      pb10: (roe - g) / (10 - g),
      pb12: (roe - g) / (12 - g),
      pb14: (roe - g) / (14 - g),
      support: earningsSupport(input, cutoff),
      histPremium: 100 * (input.close / v1.history.prices.base - 1),
      fundPremium: 100 * (input.close / v1.fundamental.prices.base - 1),
      v1tag: v1.tag,
      v2,
    })
  }
  for (const i of monthEnds) {
    const z = at(i)
    if (!z) {
      info.missing++
      continue
    }
    const { v2, v1, peOnly, pbOnly, noCredit } = z
    if (v2.status === 'ok') info.full++
    else info[v2.status]++
    if (v2.bank) info.bankAdjust++
    if (industry === '银行') {
      info.bankTotal++
      if (v1.score != null) info.oldBank++
      if (v1.status === 'conflict') info.oldBankConflict++
    }
    if (v1.score != null) info.old++
    if (v1.status === 'conflict') info.oldConflict++
    const next = ix.get(days[i + 1])
    // Missing next-day close or suspected price limit -> skip entry for all models.
    if (next === undefined || Math.abs(rows[next][2]) >= (/^(30|68)/.test(code) ? 19.5 : 9.5)) {
      info.entryBlocked++
      continue
    }
    const ret = {},
      alt = {}
    for (const h of periods) {
      const exit = i + 1 + h
      if (!days[exit]) continue
      let k = exit
      while (k > i + 1 && !ix.has(days[k])) k--
      const mark = wealth[ix.get(days[k])] / wealth[next]
      const delist = days[exit] > rows.at(-1)[0] && /退/.test(x.name)
      if (delist) info.delisted++
      const net = (x) => 100 * ((x * (1 - 0.0015)) / (1 + 0.0015) - 1)
      ret[h] = net(delist ? 0 : mark)
      alt[h] = net(mark)
    }
    info.entries++
    const support = earningsSupport(z.input, days[i])?.score ?? null
    out.push({
      date: days[i],
      code,
      industry,
      score: v2.score,
      support,
      flag: v2.status,
      tag: v2.tag,
      old: v1.score,
      peOnly,
      pbOnly,
      noCredit,
      ret,
      alt,
    })
  }
}
console.log(info)
write(join(dir, 'panel.json'), JSON.stringify({ info, out, audit }))
