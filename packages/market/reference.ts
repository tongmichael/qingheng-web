import rawGold from './data/gold.json'
import books from './data/indices.json'
import { fetchGold } from './gold'
import { fetchMembers, indices, type Members } from './members'
import type { GoldData } from '../core/gold'
export const initialBooks: Members[] = indices.map((s) => ({
  ...books.find((r) => r.id === s.code)!,
  fallback: true,
}))
export const initialGold: GoldData = {
  ...(rawGold as unknown as GoldData),
  at: 0,
  failed: ['au', 'etf', 'xau', 'usd', 'cnh', 'real', 'rates', 'tick-au', 'tick-etf', 'tick-xau'],
}
export const loadGold = (base = initialGold) => fetchGold(base)
export const loadBooks = (base = initialBooks) =>
  Promise.all(
    indices.map(async (s, i) => {
      try {
        const row = await fetchMembers(s)
        if (row.date >= base[i].date) return row
      } catch {
        /* Keep the last verified export. */
      }
      return { ...base[i], fallback: true }
    }),
  )
