import { writeFile, rename } from 'node:fs/promises'
import { fetchGold } from '../packages/market/gold'
import { initialGold } from '../packages/market/reference'
import { compareGold } from '../packages/core/gold-comparison'

async function refresh() {
  const data = await fetchGold(initialGold)
  if (data.failed.length || !compareGold(data.series, 60)) {
    throw Error('数据不全，保留旧快照。异常来源 ' + data.failed.join('、'))
  }
  const path = 'packages/market/data/gold.json'
  const temp = path + '.tmp'
  await writeFile(temp, JSON.stringify(data) + '\n')
  await rename(temp, path)
  console.log('已更新黄金，收盘日', data.series.au.at(-1)?.[0], '利率日', data.rates.at(-1)?.date)
}

refresh().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
