import { defineStore } from 'pinia'
import { ref, computed, shallowRef } from 'vue'
import { z } from 'zod'
import {
  snapshot,
  seed,
  archiveBook,
  archiveDate,
  fetchPool,
  fetchStock,
  stockRE,
} from '../../../packages/market'
import additional from '../../../packages/market/data/starter.json'
import { completedDay, evaluate, publicRating } from '@core/research'
import {
  defaults,
  isIndex,
  type Pool,
  type Account,
  type Asset,
  type Settings,
  type Price,
  type ReturnRow,
} from '@core/types'
import { createAccount } from '@core/trading'
export function keyOf(o: Asset) {
  return !isIndex(o) && seed.rows.some((x) => isIndex(x) && x.code === o.code) ? 'sz' + o.code : o.code
}
export const standalone = import.meta.env.MODE === 'static'
async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(48000) })
  if (!res.ok) throw Error('无法取得完整行情，请核对股票代码或稍后重试')
  return res.json()
}
export async function history() {
  if (!standalone) return get<ReturnRow[]>('/api/history')
  const base = (await import('../../../packages/market/data/history.json')).default as ReturnRow[]
  const { extendHistory } = await import('../../../packages/market/extension')
  return extendHistory(base).catch(() => base)
}
export const limits = z.object({
  amount: z.number().min(1000).max(1e10),
  max: z.number().min(0).max(100),
  limit: z.number().min(1).max(100),
  batch: z.number().int().min(1).max(60),
  benchmark: z.number().min(0).max(10),
})

function read<T>(key: string, d: T): T {
  try {
    return JSON.parse(localStorage.getItem('qh1' + key) ?? 'null') ?? d
  } catch {
    return d
  }
}
export const useMarket = defineStore('market', () => {
  const notice = ref('')
  let timer: number
  function notify(m: string) {
    notice.value = m
    clearTimeout(timer)
    timer = window.setTimeout(() => (notice.value = ''), 3800)
  }
  function save(key: string, o: unknown) {
    try {
      localStorage.setItem('qh1' + key, JSON.stringify(o))
      return true
    } catch {
      notify('无法写入本地存储，请检查浏览器权限')
      return false
    }
  }
  const pref = ref(limits.safeParse({ ...defaults, ...read('pref', {}) }).data ?? defaults)
  const stars = ref(z.array(z.string().regex(/^(?:sz)?\d{6}$/)).safeParse(read('stars', [])).data ?? [])
  const account = shallowRef(read<Account>('account', createAccount()))
  const t1 = ref(read<boolean>('t1', false) === true)
  const failed = ref<string[]>([])
  const pool = shallowRef<Pool>(snapshot()),
    busy = ref(false)
  // Unversioned browsers with saved data keep the original pool and all user overrides.
  const version = read<number>('poolVersion', 0)
  const legacy =
    version === 1 ||
    (!version &&
      ['stars', 'added', 'removed', 'pref', 'account', 't1'].some((k) => read(k, null) !== null))
  if (!version) save('poolVersion', legacy ? 1 : 2)
  const starters = legacy ? [] : (additional as unknown as Asset[])
  const defaultsKeys = new Set(
    legacy
      ? seed.rows.map(keyOf)
      : ['600036', '600900', '601088', '600941', '002384', ...starters.map(keyOf)],
  )
  const archive = new Map(archiveBook)
  for (const o of starters) {
    const row = o.valuationRows?.find(
      (r) => r.code === o.code && r.date === archiveDate && r.close === o.close,
    )
    if (row) archive.set(o.code, publicRating(row, archiveDate))
  }
  const extras = shallowRef<Asset[]>(starters)
  const ratingDay = computed(() => completedDay(pool.value.benchmark) ?? archiveDate)
  const archiveMode = computed(() => ratingDay.value === archiveDate)
  const inventory = computed(() =>
    [...pool.value.rows, ...extras.value].map((o) =>
      evaluate(o, ratingDay.value, archiveMode.value && !isIndex(o) ? archive.get(o.code) : undefined),
    ),
  )
  const savedKeys = z.array(z.string().regex(/^(?:sz)?\d{6}$/))
  const added = ref(
    savedKeys.safeParse(
      read(
        'added',
        stars.value.filter((c) => !defaultsKeys.has(c)),
      ),
    ).data ?? [],
  )
  const removed = ref(
    z
      .array(z.object({ key: z.string().regex(/^(?:sz)?\d{6}$/), name: z.string() }))
      .safeParse(read('removed', [])).data ?? [],
  )
  const contains = (key: string) =>
    !removed.value.some((r) => r.key === key) && (defaultsKeys.has(key) || added.value.includes(key))
  const list = computed(() => inventory.value.filter((o) => contains(keyOf(o))))
  function add(key: string) {
    if (!defaultsKeys.has(key) && !added.value.includes(key)) added.value = [key, ...added.value]
    removed.value = removed.value.filter((r) => r.key !== key)
    save('added', added.value)
    save('removed', removed.value)
  }
  function remove(key: string, name: string) {
    removed.value = [{ key, name }, ...removed.value.filter((r) => r.key !== key)]
    added.value = added.value.filter((k) => k !== key)
    stars.value = stars.value.filter((c) => c !== key)
    failed.value = failed.value.filter((c) => c !== key.replace(/^sz/, ''))
    save('stars', stars.value)
    save('added', added.value)
    save('removed', removed.value)
    notify('已移除 ' + name + '，可以从已移除列表恢复')
  }
  async function restore(key: string) {
    try {
      if (!inventory.value.some((o) => keyOf(o) === key)) await lookup(key, true)
      add(key)
      notify('已恢复到标的池')
    } catch {
      notify('暂时无法取得该标的行情，请稍后再试')
    }
  }
  const prices = computed<Price[]>(() => [
    ...pool.value.funds,
    ...inventory.value.filter((o) => !isIndex(o)),
  ])
  const latest = computed(() =>
    list.value
      .map((o) => o.date)
      .sort()
      .at(-1)!,
  )
  const synced = computed(() => list.value.filter((o) => !o.fallback).length)
  const fundCount = computed(() => pool.value.funds.filter((x) => !x.fallback).length)
  const report = computed(
    () =>
      '标的报价 ' +
      synced.value +
      '/' +
      (list.value.length + failed.value.length) +
      ' · ETF ' +
      fundCount.value +
      '/' +
      pool.value.funds.length +
      ' · 未更新 ' +
      (list.value.length +
        failed.value.length +
        pool.value.funds.length -
        synced.value -
        fundCount.value) +
      ' 项',
  )
  const status = computed(() =>
    busy.value
      ? '正在更新行情'
      : !synced.value
        ? '使用历史快照'
        : synced.value +
          fundCount.value +
          '/' +
          (list.value.length + failed.value.length + pool.value.funds.length) +
          ' 报价已更新',
  )
  function toggle(code: string) {
    stars.value = stars.value.includes(code)
      ? stars.value.filter((c) => c !== code)
      : [code, ...stars.value]
    save('stars', stars.value)
  }
  function preferences(s: Settings) {
    pref.value = limits.parse(s)
    if (save('pref', pref.value)) notify('已保存个人策略，市场评级保持不变')
  }
  function lock(state: boolean) {
    t1.value = state
    save('t1', state)
  }
  function commit(a: Account) {
    if (JSON.stringify(read('account', createAccount())) !== JSON.stringify(account.value))
      throw Error('其他页面已修改账户，请刷新后重试')
    if (!save('account', a)) throw Error('保存失败，模拟账户没有变动')
    account.value = a
  }
  async function lookup(key: string, force = false) {
    const code = key.replace(/^sz/, '')
    if (!stockRE.test(code)) throw Error('请输入 6 位沪深 A 股或 920 开头的北交所代码')
    const row = await (standalone
      ? fetchStock(code)
      : get<Asset>('/api/stock?code=' + code + (force ? '&refresh=1' : '')))
    if (row.code !== code) throw Error('返回的证券代码不匹配')
    if (row.date < (extras.value.find((a) => a.code === code)?.date ?? ''))
      throw Error('新报价早于现有行情')
    failed.value = failed.value.filter((c) => c !== code)
    extras.value = extras.value.some((a) => a.code === code)
      ? extras.value.map((a) => (a.code === code ? row : a))
      : [row, ...extras.value]
  }
  async function refresh(force = false) {
    if (busy.value) return
    busy.value = true
    try {
      const next = await (standalone
        ? fetchPool()
        : get<Pool>('/api/pool' + (force ? '?refresh=1' : '')))
      const prev = pool.value
      const keep = <T extends Price>(x: T, old: T) =>
        x.fallback || x.date < old.date ? { ...old, fallback: true } : x
      pool.value = {
        ...next,
        benchmark: keep(next.benchmark, prev.benchmark),
        rows: next.rows.map((x, i) => keep(x, prev.rows[i])),
        funds: next.funds.map((x, i) => keep(x, prev.funds[i])),
      }
      const codes = [
        ...new Set(
          [
            ...Object.keys(account.value.holdings),
            ...stars.value.filter((s) => !next.rows.some((o) => o.code === s) && contains(s)),
            ...added.value.filter((k) => !next.rows.some((o) => keyOf(o) === k)),
            ...starters.map(keyOf).filter(contains),
          ].map((c) => c.replace(/^sz/, '')),
        ),
      ].filter((c) => stockRE.test(c) && !next.rows.some((x) => !isIndex(x) && x.code === c))
      failed.value = []
      for (let i = 0; i < codes.length; i += 3) {
        await Promise.all(
          codes.slice(i, i + 3).map(async (code) => {
            try {
              await lookup(code, force)
            } catch {
              if (!extras.value.some((x) => x.code === code)) failed.value.push(code)
              extras.value = extras.value.map((x) => (x.code === code ? { ...x, fallback: true } : x))
            }
          }),
        )
      }
      if (force) notify(report.value)
    } catch {
      extras.value = extras.value.map((x) => ({ ...x, fallback: true }))
      pool.value = {
        at: 0,
        benchmark: { ...pool.value.benchmark, fallback: true },
        rows: pool.value.rows.map((x) => ({ ...x, fallback: true })),
        funds: pool.value.funds.map((x) => ({ ...x, fallback: true })),
      }
      notify('网络不可用，请核对数据日期')
    } finally {
      busy.value = false
    }
  }
  return {
    inventory,
    contains,
    removed,
    add,
    remove,
    restore,
    ratingDay,
    archiveMode,
    failed,
    report,
    pref,
    stars,
    pool,
    account,
    t1,
    busy,
    notice,
    list,
    prices,
    latest,
    synced,
    status,
    notify,
    refresh,
    lookup,
    toggle,
    preferences,
    commit,
    lock,
  }
})
