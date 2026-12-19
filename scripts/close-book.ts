import { writeFile, rename } from 'node:fs/promises'
import { industryValue, type IndustrySnapshot } from '../packages/core/industry-value'
import { getStock, quotes, ticker } from '../packages/market/providers/sources'
import seed from '../packages/market/data/snapshot.json'
import benchmark from '../packages/market/data/shanghai.json'
async function run() {
  const day = benchmark.date
  const stocks = seed.rows.filter((s) => !s.etf)
  const prices = await quotes(stocks.map((s) => ticker(s.code)))
  const book: IndustrySnapshot[] = []
  for (const stock of stocks) {
    const data = await getStock(stock.code, prices[ticker(stock.code)])
    const row = data.valuationRows?.find((r) => r.date === day)
    if (
      !row ||
      row.close !== stock.close ||
      data.quote?.date !== day ||
      data.quote.close !== row.close ||
      data.quote.time < '15:00' ||
      stock.sector !== row.sector
    )
      throw Error(stock.name + ' 收盘资料与存档不一致')
    const value = industryValue(row, day)
    if (value.score === null || (value.industry === '银行' && !value.bank))
      throw Error(stock.name + ' 数据不完整 ' + value.notes.join('、'))
    console.log(stock.name, row.date, value.score, value.tag, value.bank?.adjustmentPct, value.notes)
    book.push(row)
  }
  const path = 'packages/market/data/close-book.json'
  await writeFile(path + '.tmp', JSON.stringify(book) + '\n')
  await rename(path + '.tmp', path)
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
