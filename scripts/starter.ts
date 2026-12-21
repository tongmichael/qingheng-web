import { writeFileSync } from 'node:fs'
import { archiveDate } from '../packages/market'
import { getStock } from '../packages/market/providers/sources'
import { yearChange, publicRating } from '../packages/core/research'

// Additional industries for first visits, paired with five archived stocks already in the index pool.
async function main() {
  const rows = await Promise.all(
    ['000858', '002594', '600276', '000333', '300750'].map(async (code) => {
      const x = await getStock(code, null, undefined, archiveDate)
      const r = x.valuationRows?.find((v) => v.date === archiveDate)
      console.log(x.code, x.name, x.date, x.sector, r && publicRating(r, archiveDate)?.score)
      if (
        x.code !== code ||
        x.date !== archiveDate ||
        !r ||
        !x.sector ||
        r.close !== x.close ||
        publicRating(r, archiveDate).score == null
      )
        throw Error('须与收盘存档同步更新 ' + code)
      return {
        ...x,
        ytd: yearChange(x),
        series: x.series.slice(-241),
        pes: x.pes.filter((_, i, a) => i % 5 === 0 || i === a.length - 1),
        valuationRows: [r],
        fallback: true,
      }
    }),
  )
  writeFileSync('packages/market/data/starter.json', JSON.stringify(rows) + '\n')
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
