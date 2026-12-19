import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import { initialBooks, initialGold, loadBooks, loadGold } from '../../../packages/market/reference'
import { indices, type Members } from '../../../packages/market/members'
import type { GoldData } from '@core/gold'
import { isIndex, type Asset } from '@core/types'
export { indices }
async function get<T>(url: string): Promise<T> {
  const r = await fetch('/api/' + url, { signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw Error('服务暂不可用')
  return r.json()
}
export const useStandard = defineStore('standard', () => {
  const books = shallowRef<Members[]>(initialBooks),
    gold = shallowRef<GoldData>(initialGold)
  const goldBusy = ref(false),
    bookBusy = ref(false)
  const goldStatus = computed(() =>
    goldBusy.value
      ? '正在更新'
      : !gold.value.at || gold.value.failed.length === 10
        ? '历史快照'
        : gold.value.failed.length
          ? '部分为快照'
          : '行情已更新',
  )
  async function refreshGold(force = false) {
    if (goldBusy.value || (!force && Date.now() - gold.value.at < 180000)) return
    goldBusy.value = true
    try {
      const old = gold.value
      const data = import.meta.env.MODE === 'static' ? await loadGold(old) : await get<GoldData>('gold')
      gold.value = data
    } catch {
      gold.value = { ...gold.value, at: 0, failed: initialGold.failed }
    } finally {
      goldBusy.value = false
    }
  }
  async function refreshBooks() {
    if (bookBusy.value) return
    bookBusy.value = true
    try {
      books.value =
        import.meta.env.MODE === 'static'
          ? await loadBooks(books.value)
          : await get<Members[]>('members')
    } catch {
      books.value = books.value.map((b) => ({ ...b, fallback: true }))
    } finally {
      bookBusy.value = false
    }
  }
  function membership(o: Asset) {
    return isIndex(o)
      ? []
      : indices.filter((s, i) => books.value[i].members.includes(o.code)).map((x) => x.name)
  }
  return { books, gold, goldBusy, goldStatus, bookBusy, refreshGold, refreshBooks, membership }
})
