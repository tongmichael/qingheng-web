import { writeFileSync } from 'node:fs'
import { fetchTechnologyInputs, checkCompany } from '../packages/market/technology'
import { qualityScope, type CompanyReview } from '../packages/core/security-review'
import type { IndustrySnapshot } from '../packages/core/industry-value'
import records from '../packages/market/data/close-book.json'
async function build() {
  const book: CompanyReview[] = []
  for (const s of records as unknown as IndustrySnapshot[]) {
    if (qualityScope(s.sector) !== 'corporate') continue
    const x = await fetchTechnologyInputs(s.code, s.date)
    const entry = checkCompany(s, s.date, x)
    console.log(s.code, entry.period, entry.quality?.coverage, entry.technology?.available)
    book.push(entry)
  }
  if (!book.length) throw Error('没有匹配的收盘数据')
  writeFileSync('packages/market/data/quality-book.json', JSON.stringify(book, null, 2) + '\n')
}
build().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
